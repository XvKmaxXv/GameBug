import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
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
import { addCartItemSchema, applyCouponSchema, type Cart, cartSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { JOGO_NAO_ENCONTRADO } from "../catalog/catalog.service";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import {
  CARRINHO_CHEIO,
  CartService,
  EM_PIX_AGUARDANDO,
  FORA_DO_CARRINHO,
  JA_NA_BIBLIOTECA,
  JA_NO_CARRINHO,
} from "./cart.service";
import {
  CARRINHO_VAZIO,
  CUPOM_EXPIRADO,
  CUPOM_INVALIDO,
  CUPOM_JA_USADO,
  CUPOM_MINIMO,
  CUPOM_SO_PROMOCAO,
} from "./coupons";

class CartDto extends createZodDto(cartSchema) {}
class AddCartItemDto extends createZodDto(addCartItemSchema) {}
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
    summary: "Adicionar um jogo",
    description:
      "Exige login. Cada jogo entra uma vez só, e o carrinho aceita no máximo 10. Jogo da biblioteca ou de um " +
      "Pix aguardando pagamento não entra.",
  })
  @ApiBody({ type: AddCartItemDto, examples: { jogo: { value: { jogo_id: 3 } } } })
  @ApiCreatedResponse({
    description: "Jogo adicionado; devolve o carrinho.",
    type: CartDto,
    example: SEM_CUPOM,
  })
  @ApiNotFoundResponse({
    description: "Jogo inexistente.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", JOGO_NAO_ENCONTRADO).value,
  })
  @ApiConflictResponse({
    description: "Jogo já no carrinho, já na biblioteca, num Pix aguardando ou carrinho cheio.",
    type: ProblemDetailsDto,
    examples: {
      noCarrinho: conflito(JA_NO_CARRINHO),
      naBiblioteca: conflito(JA_NA_BIBLIOTECA),
      pixAguardando: conflito(EM_PIX_AGUARDANDO),
      cheio: conflito(CARRINHO_CHEIO),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` ausente ou não inteiro.",
    type: ProblemDetailsDto,
    examples: { validacao: VALIDACAO },
  })
  @unauthorized
  add(@Body() body: AddCartItemDto, @CurrentSession() session: TestSession): Promise<Cart> {
    return this.cart.add(session, body.jogo_id);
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
      "pedido pago por sessão). A base do cupom é a soma dos itens sem promoção; o percentual é calculado uma " +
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
