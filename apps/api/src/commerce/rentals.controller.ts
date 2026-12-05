import { Body, Controller, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { type Cart, cartSchema, renewSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { CARRINHO_CHEIO, JA_NO_CARRINHO } from "./cart.service";
import { RentalsService } from "./rentals.service";
import { ALUGUEL_EXPIRADO, ALUGUEL_NAO_ENCONTRADO, LIMITE_RENOVACAO } from "./rental-rules";

class CartDto extends createZodDto(cartSchema) {}
class RenewDto extends createZodDto(renewSchema) {}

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

  @Post(":id/renew")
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
    description: "Aluguel expirado ou encerrado, limite de 60 dias, jogo já no carrinho ou carrinho cheio.",
    type: ProblemDetailsDto,
    examples: {
      expirado: problema(409, "Conflito", ALUGUEL_EXPIRADO),
      limite: problema(409, "Conflito", LIMITE_RENOVACAO),
      noCarrinho: problema(409, "Conflito", JA_NO_CARRINHO),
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
