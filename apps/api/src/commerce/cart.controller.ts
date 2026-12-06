import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  addCartItemSchema,
  applyCouponSchema,
  type Cart,
  cartSchema,
  patchCartItemSchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { JOGO_NAO_ENCONTRADO } from "../catalog/catalog.service";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { INCLUSO_NA_ASSINATURA } from "../subscription/rules";
import {
  CARRINHO_CHEIO,
  CartService,
  EM_PIX_AGUARDANDO,
  FORA_DO_CARRINHO,
  JA_NA_BIBLIOTECA,
  JA_NO_CARRINHO,
} from "./cart.service";
import {
  INICIO_LONGE,
  INICIO_NO_PASSADO,
  JA_ALUGA,
  LIMITE_RENOVACAO,
  RENOVACAO_SEM_INICIO,
  SO_ALUGUEL_TEM_PERIODO,
} from "./rental-rules";
import {
  CARRINHO_VAZIO,
  CUPOM_EXPIRADO,
  CUPOM_INVALIDO,
  CUPOM_JA_USADO,
  CUPOM_MINIMO,
  CUPOM_SO_ALUGUEL,
  CUPOM_SO_PROMOCAO,
} from "./coupons";

class CartDto extends createZodDto(cartSchema) {}
class AddCartItemDto extends createZodDto(addCartItemSchema) {}
class PatchCartItemDto extends createZodDto(patchCartItemSchema) {}
class ApplyCouponDto extends createZodDto(applyCouponSchema) {}

const EXEMPLO: Cart = {
  itens: [
    {
      jogo_id: 3,
      slug: "vale-dos-ecos",
      nome: "Vale dos Ecos",
      preco: 79.9,
      preco_promocional: null,
      em_promocao: false,
      preco_vigente: 79.9,
      tipo: "compra",
      dias: null,
      inicio: null,
      ultimo_dia: null,
      renovacao_de: null,
    },
    {
      jogo_id: 11,
      slug: "pista-neon",
      nome: "Pista Neon",
      preco: 59.9,
      preco_promocional: 39.9,
      em_promocao: true,
      preco_vigente: 39.9,
      tipo: "compra",
      dias: null,
      inicio: null,
      ultimo_dia: null,
      renovacao_de: null,
    },
  ],
  quantidade: 2,
  subtotal: 119.8,
  cupom: { codigo: "BEMVINDO10", desconto: 7.99 },
  desconto_cupom: 7.99,
  total: 111.81,
  aviso_cupom: null,
  agora: "2026-11-29T15:00:00.000Z",
};
const SEM_CUPOM: Cart = { ...EXEMPLO, cupom: null, desconto_cupom: 0, total: 119.8 };

const problema = (status: number, title: string, detail: string) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail },
});
const conflito = (detail: string) => problema(409, "Conflito", detail);
const invalido = (detail: string) => problema(422, "Dados inválidos", detail);
const VALIDACAO = {
  summary: "Corpo ou parâmetro inválido",
  value: {
    type: "about:blank",
    title: "Dados inválidos",
    status: 422,
    detail: "Os dados enviados são inválidos.",
    errors: [{ campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" }],
  },
};
const invalidoCampo = (campo: string, mensagem: string) => ({
  summary: mensagem,
  value: {
    type: "about:blank",
    title: "Dados inválidos",
    status: 422,
    detail: "Os dados enviados são inválidos.",
    errors: [{ campo, mensagem }],
  },
});
const ALUGUEL: Cart = {
  ...SEM_CUPOM,
  itens: [
    {
      jogo_id: 3,
      slug: "vale-dos-ecos",
      nome: "Vale dos Ecos",
      preco: 19.9,
      preco_promocional: null,
      em_promocao: false,
      preco_vigente: 19.9,
      tipo: "aluguel",
      dias: 7,
      inicio: "2026-12-07",
      ultimo_dia: "2026-12-13",
      renovacao_de: null,
    },
  ],
  quantidade: 1,
  subtotal: 19.9,
  total: 19.9,
};

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

const REGRAS_DO_CUPOM =
  "O cupom é reavaliado em toda resposta do carrinho: se deixou de valer (item removido, `MENOS20` abaixo de " +
  "R$ 100,00, promoção que mudou a base, carrinho esvaziado), sai do carrinho e `aviso_cupom` traz o motivo uma " +
  "vez: na resposta da ação que tirou o cupom, ou na próxima leitura se a mudança veio de fora, como o relógio.";

@ApiTags("Carrinho e Checkout")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("cart")
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({
    summary: "Ver o carrinho",
    description:
      "Exige login. Itens com o preço vigente no relógio da sessão (o promocional, se a promoção está ativa), " +
      "`subtotal`, cupom, `desconto_cupom` e `total`, em reais. `agora` é a hora do relógio da sessão. " +
      REGRAS_DO_CUPOM,
  })
  @ApiOkResponse({
    description: "O carrinho.",
    type: CartDto,
    examples: {
      comCupom: { summary: "Com cupom", value: EXEMPLO },
      cupomSaiu: {
        summary: "Cupom que deixou de valer",
        value: {
          ...SEM_CUPOM,
          itens: [EXEMPLO.itens[1]!],
          quantidade: 1,
          subtotal: 39.9,
          total: 39.9,
          aviso_cupom: CUPOM_SO_PROMOCAO,
        },
      },
    },
  })
  @unauthorized
  get(@CurrentSession() session: TestSession): Promise<Cart> {
    return this.cart.get(session);
  }

  @Post("items")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Adicionar um jogo (compra ou aluguel)",
    description:
      'Exige login. Compra: `{ jogo_id }`. Aluguel: `{ jogo_id, tipo: "aluguel", dias, inicio }`, com `dias` ' +
      "3, 7 ou 14 e `inicio` (AAAA-MM-DD, dia de Brasília) de hoje até hoje + 30; cobre de `inicio` até " +
      "`inicio + dias - 1` (`ultimo_dia`) e custa o preço do período, mesmo com o jogo em promoção. Cada jogo " +
      "entra uma vez só, como compra ou aluguel, e o carrinho aceita no máximo 10. Jogo da biblioteca, com " +
      "aluguel ativo ou agendado (use a renovação) ou de um Pix aguardando pagamento não entra.",
  })
  @ApiBody({
    type: AddCartItemDto,
    examples: {
      compra: { value: { jogo_id: 3 } },
      aluguel: { value: { jogo_id: 3, tipo: "aluguel", dias: 7, inicio: "2026-12-07" } },
    },
  })
  @ApiCreatedResponse({
    description: "Jogo adicionado; devolve o carrinho.",
    type: CartDto,
    examples: {
      compra: { summary: "Compra", value: SEM_CUPOM },
      aluguel: { summary: "Aluguel", value: ALUGUEL },
    },
  })
  @ApiNotFoundResponse({
    description: "Jogo inexistente.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", JOGO_NAO_ENCONTRADO).value,
  })
  @ApiConflictResponse({
    description:
      "Jogo já no carrinho, já na biblioteca, já alugado (ativo ou agendado), num Pix aguardando, carrinho cheio " +
      "ou, no aluguel, jogo incluso na assinatura com acesso (`teste`, `ativa` ou `cancelada`; com `pendente`, pode).",
    type: ProblemDetailsDto,
    examples: {
      noCarrinho: conflito(JA_NO_CARRINHO),
      naBiblioteca: conflito(JA_NA_BIBLIOTECA),
      jaAluga: conflito(JA_ALUGA),
      pixAguardando: conflito(EM_PIX_AGUARDANDO),
      cheio: conflito(CARRINHO_CHEIO),
      inclusoNaAssinatura: conflito(INCLUSO_NA_ASSINATURA),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` ausente ou não inteiro; no aluguel, `dias` ou `inicio` inválidos.",
    type: ProblemDetailsDto,
    examples: {
      validacao: VALIDACAO,
      dias: invalidoCampo("dias", "Escolha 3, 7 ou 14 dias."),
      inicioPassado: invalidoCampo("inicio", INICIO_NO_PASSADO),
      inicioLonge: invalidoCampo("inicio", INICIO_LONGE),
      inicioFormato: invalidoCampo("inicio", "Data inválida."),
    },
  })
  @unauthorized
  add(@Body() body: AddCartItemDto, @CurrentSession() session: TestSession): Promise<Cart> {
    return this.cart.add(session, body);
  }

  @Patch("items/:jogo_id")
  @ApiOperation({
    summary: "Trocar o período ou o início de um aluguel",
    description:
      "Exige login. Troca `dias` e/ou `inicio` de um aluguel que está no carrinho (as mesmas regras e mensagens " +
      "da adição) e recalcula o total. Numa renovação só `dias` muda (mandar `inicio` é 409) e o limite de " +
      "hoje + 60 dias vale de novo. Item de compra → 409.",
  })
  @ApiParam({ name: "jogo_id", example: 3, description: "Id numérico do jogo." })
  @ApiBody({
    type: PatchCartItemDto,
    examples: { periodo: { value: { dias: 14 } }, inicio: { value: { dias: 3, inicio: "2026-12-10" } } },
  })
  @ApiOkResponse({ description: "Aluguel alterado; devolve o carrinho.", type: CartDto, example: ALUGUEL })
  @ApiNotFoundResponse({
    description: "O jogo não está no carrinho.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", FORA_DO_CARRINHO).value,
  })
  @ApiConflictResponse({
    description: "Item de compra, `inicio` numa renovação ou renovação além do limite de 60 dias.",
    type: ProblemDetailsDto,
    examples: {
      compra: conflito(SO_ALUGUEL_TEM_PERIODO),
      renovacao: conflito(RENOVACAO_SEM_INICIO),
      limite: conflito(LIMITE_RENOVACAO),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "`dias` ou `inicio` inválidos, ou corpo sem nenhum dos dois (campo `(corpo)`).",
    type: ProblemDetailsDto,
    examples: {
      dias: invalidoCampo("dias", "Escolha 3, 7 ou 14 dias."),
      inicioPassado: invalidoCampo("inicio", INICIO_NO_PASSADO),
      inicioLonge: invalidoCampo("inicio", INICIO_LONGE),
      vazio: invalidoCampo("(corpo)", "Informe dias ou inicio."),
      idInvalido: VALIDACAO,
    },
  })
  @unauthorized
  patch(
    @Param("jogo_id") jogoId: string,
    @Body() body: PatchCartItemDto,
    @CurrentSession() session: TestSession,
  ): Promise<Cart> {
    if (!/^\d+$/.test(jogoId)) {
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
        { campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" },
      ]);
    }
    return this.cart.patch(session, Number(jogoId), body);
  }

  @Delete("items/:jogo_id")
  @ApiOperation({ summary: "Remover um jogo", description: "Exige login. " + REGRAS_DO_CUPOM })
  @ApiParam({ name: "jogo_id", example: 3, description: "Id numérico do jogo." })
  @ApiOkResponse({ description: "Jogo removido; devolve o carrinho.", type: CartDto, example: SEM_CUPOM })
  @ApiNotFoundResponse({
    description: "O jogo não está no carrinho.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", FORA_DO_CARRINHO).value,
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` não é um número inteiro.",
    type: ProblemDetailsDto,
    examples: { validacao: VALIDACAO },
  })
  @unauthorized
  remove(@Param("jogo_id") jogoId: string, @CurrentSession() session: TestSession): Promise<Cart> {
    if (!/^\d+$/.test(jogoId)) {
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
        { campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" },
      ]);
    }
    return this.cart.remove(session, Number(jogoId));
  }

  @Post("coupon")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Aplicar um cupom",
    description:
      "Exige login. Um cupom por carrinho: aplicar outro troca o anterior (se o novo for recusado, o anterior " +
      "fica). O código vale sem diferenciar maiúsculas e ignorando espaços nas pontas. Cupons: `BEMVINDO10` " +
      "(10%), `MENOS20` (R$ 20,00 com base de R$ 100,00 ou mais), `VERAO2025` (expirado) e `UMAVEZ` (15%, um " +
      "pedido pago por sessão). A base do cupom é a soma dos itens de compra sem promoção (aluguéis ficam fora; carrinho só de aluguéis é recusado); o percentual é calculado uma " +
      "vez sobre a base, arredondado para o centavo mais próximo.",
  })
  @ApiBody({ type: ApplyCouponDto, examples: { cupom: { value: { codigo: "BEMVINDO10" } } } })
  @ApiOkResponse({ description: "Cupom aplicado; devolve o carrinho.", type: CartDto, example: EXEMPLO })
  @ApiConflictResponse({
    description: "`UMAVEZ` já usado num pedido pago, ou carrinho vazio.",
    type: ProblemDetailsDto,
    examples: { jaUsado: conflito(CUPOM_JA_USADO), vazio: conflito(CARRINHO_VAZIO) },
  })
  @ApiUnprocessableEntityResponse({
    description: "Cupom inexistente, expirado ou que não vale para este carrinho; ou corpo inválido.",
    type: ProblemDetailsDto,
    examples: {
      invalido: invalido(CUPOM_INVALIDO),
      expirado: invalido(CUPOM_EXPIRADO),
      soPromocao: invalido(CUPOM_SO_PROMOCAO),
      soAluguel: invalido(CUPOM_SO_ALUGUEL),
      minimo: invalido(CUPOM_MINIMO),
    },
  })
  @unauthorized
  applyCoupon(@Body() body: ApplyCouponDto, @CurrentSession() session: TestSession): Promise<Cart> {
    return this.cart.applyCoupon(session, body.codigo);
  }

  @Delete("coupon")
  @ApiOperation({
    summary: "Remover o cupom",
    description: "Exige login. Sem cupom aplicado, não muda nada.",
  })
  @ApiOkResponse({ description: "Cupom removido; devolve o carrinho.", type: CartDto, example: SEM_CUPOM })
  @unauthorized
  removeCoupon(@CurrentSession() session: TestSession): Promise<Cart> {
    return this.cart.removeCoupon(session);
  }
}
