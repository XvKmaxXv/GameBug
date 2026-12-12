import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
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
import { type Cart, type Rental, cartSchema, rentalSchema, renewSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import {
  ApiPagamentoForaResponse,
  ProblemDetailsDto,
  UNAUTHORIZED_EXAMPLE,
} from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { INCLUSO_NA_ASSINATURA } from "../subscription/rules";
import { CARRINHO_CHEIO, EM_PIX_AGUARDANDO, JA_NO_CARRINHO } from "./cart.service";
import { RentalsService } from "./rentals.service";
import { ALUGUEL_EXPIRADO, ALUGUEL_NAO_ENCONTRADO, LIMITE_RENOVACAO } from "./rental-rules";

class CartDto extends createZodDto(cartSchema) {}
class RenewDto extends createZodDto(renewSchema) {}
class RentalDto extends createZodDto(rentalSchema) {}

const RENTAL_ID = "0b7e5c52-6f0e-4c1d-9a55-3d1f2f7a9c10";
const CARRINHO: Cart = {
  itens: [
    {
      jogo_id: 20,
      slug: "noite-sem-lua",
      nome: "Noite sem Lua",
      preco: 19.9,
      preco_promocional: null,
      em_promocao: false,
      preco_vigente: 19.9,
      tipo: "aluguel",
      dias: 7,
      inicio: null,
      ultimo_dia: "2026-12-14",
      renovacao_de: RENTAL_ID,
    },
  ],
  quantidade: 1,
  subtotal: 19.9,
  cupom: null,
  desconto_cupom: 0,
  total: 19.9,
  aviso_cupom: null,
  agora: "2026-12-07T15:00:00.000Z",
};

const ALUGUEL: Rental = {
  id: RENTAL_ID,
  jogo_id: 20,
  slug: "noite-sem-lua",
  nome: "Noite sem Lua",
  status: "ativo",
  inicio: "2026-12-02",
  ultimo_dia: "2026-12-08",
  comeca_em: "2026-12-02T15:00:00.000Z",
  vence_em: "2026-12-09T03:00:00.000Z",
  dias_restantes: 2,
  encerrado_em: null,
  pedidos: [{ id: "6c1f6f2e-0a3b-4d7e-8f19-2b5d9e4a7c33", numero: "GB-0003", tipo: "aluguel", dias: 7 }],
};

const problema = (status: number, title: string, detail: string) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail },
});

@ApiTags("Aluguel")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("rentals")
export class RentalsController {
  constructor(private readonly rentals: RentalsService) {}

  @Get()
  @ApiOperation({
    summary: "Listar os aluguéis",
    description:
      "Exige login. Aluguéis da sessão: `ativo` (vencimento mais próximo primeiro), `agendado` (início mais " +
      "próximo), `expirado` (mais recente primeiro) e `encerrado` (jogo comprado depois). `dias_restantes` conta " +
      "os dias de Brasília até o vencimento no `ativo` e é 0 nos outros.",
  })
  @ApiOkResponse({ description: "Aluguéis da sessão.", type: [RentalDto], example: [ALUGUEL] })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  list(@CurrentSession() session: TestSession): Promise<Rental[]> {
    return this.rentals.list(session, true);
  }

  @Get(":id")
  @ApiOperation({ summary: "Detalhe de um aluguel", description: "Exige login." })
  @ApiParam({ name: "id", example: RENTAL_ID, description: "Id (uuid) do aluguel." })
  @ApiOkResponse({ description: "O aluguel.", type: RentalDto, example: ALUGUEL })
  @ApiNotFoundResponse({
    description: "Aluguel inexistente, de outra sessão ou com id que não é um uuid.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", ALUGUEL_NAO_ENCONTRADO).value,
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  get(@Param("id") id: string, @CurrentSession() session: TestSession): Promise<Rental> {
    return this.rentals.get(session, id);
  }

  @Post(":id/renew")
  @ApiPagamentoForaResponse()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Renovar um aluguel",
    description:
      "Exige login. Põe no carrinho a renovação do aluguel (`ativo` ou `agendado`) por 3, 7 ou 14 dias, com o " +
      "preço do período; ela é paga no checkout como qualquer item. O novo período começa no fim do atual: " +
      "o último dia coberto depois da renovação é o último dia atual + `dias`, e não pode passar de hoje + 60 dias. " +
      "Aluguel `expirado` ou `encerrado` não se renova (alugue de novo).",
  })
  @ApiParam({ name: "id", example: RENTAL_ID, description: "Id do aluguel (`GET /api/library`)." })
  @ApiBody({ type: RenewDto, examples: { sete: { value: { dias: 7 } } } })
  @ApiCreatedResponse({
    description: "Renovação no carrinho; devolve o carrinho.",
    type: CartDto,
    example: CARRINHO,
  })
  @ApiNotFoundResponse({
    description: "Aluguel inexistente ou de outra sessão.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", ALUGUEL_NAO_ENCONTRADO).value,
  })
  @ApiConflictResponse({
    description:
      "Aluguel expirado ou encerrado, jogo incluso na assinatura com acesso, limite de 60 dias, jogo já no " +
      "carrinho, jogo em Pix aguardando ou carrinho cheio.",
    type: ProblemDetailsDto,
    examples: {
      expirado: problema(409, "Conflito", ALUGUEL_EXPIRADO),
      inclusoNaAssinatura: problema(409, "Conflito", INCLUSO_NA_ASSINATURA),
      limite: problema(409, "Conflito", LIMITE_RENOVACAO),
      noCarrinho: problema(409, "Conflito", JA_NO_CARRINHO),
      pixAguardando: problema(409, "Conflito", EM_PIX_AGUARDANDO),
      cheio: problema(409, "Conflito", CARRINHO_CHEIO),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "`dias` fora de 3, 7 ou 14.",
    type: ProblemDetailsDto,
    example: {
      type: "about:blank",
      title: "Dados inválidos",
      status: 422,
      detail: "Os dados enviados são inválidos.",
      errors: [{ campo: "dias", mensagem: "Escolha 3, 7 ou 14 dias." }],
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  renew(
    @Param("id") id: string,
    @Body() body: RenewDto,
    @CurrentSession() session: TestSession,
  ): Promise<Cart> {
    return this.rentals.renew(session, id, body.dias);
  }
}
