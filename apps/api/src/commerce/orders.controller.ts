import { Controller, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type Order, orderSchema, type OrderSummary, orderSummarySchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import {
  ApiPagamentoForaResponse,
  ProblemDetailsDto,
  UNAUTHORIZED_EXAMPLE,
} from "../common/problem-details.dto";
import { publicOrigin } from "../common/public-origin";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { pixCodigo } from "./checkout.service";
import { NAO_E_PIX, OrdersService, PEDIDO_NAO_ENCONTRADO, PIX_EXPIRADO } from "./orders.service";

class OrderDto extends createZodDto(orderSchema) {}
class OrderSummaryDto extends createZodDto(orderSummarySchema) {}

const ID = "5f0c2a8e-3b1d-4c6e-9a7f-2d8b4e1c6a90";
const PEDIDO: Order = {
  id: ID,
  numero: "GB-0003",
  criado_em: "2026-11-29T15:00:00.000Z",
  status: "pago",
  itens: [
    {
      jogo_id: 3,
      slug: "vale-dos-ecos",
      nome: "Vale dos Ecos",
      preco_pago: 79.9,
      preco_original: 79.9,
      tipo: "compra",
      dias: null,
      inicio: null,
      ultimo_dia: null,
      renovacao: null,
    },
  ],
  subtotal: 79.9,
  cupom: "BEMVINDO10",
  desconto_cupom: 7.99,
  total: 71.91,
  pagamento: { tipo: "cartao", final: "1111", parcelas: 2 },
  comprador_email: "qa+compra@exemplo.test",
};
const PEDIDO_PIX: Order = {
  ...PEDIDO,
  status: "aguardando_pagamento",
  pagamento: { tipo: "pix", codigo: pixCodigo(ID, 7191), expira_em: "2026-11-29T15:30:00.000Z" },
};
const RESUMOS: OrderSummary[] = [
  {
    id: ID,
    numero: "GB-0003",
    criado_em: "2026-11-29T15:00:00.000Z",
    status: "pago",
    quantidade: 1,
    total: 71.91,
  },
  {
    id: "0b7d9d2e-6a41-4a0b-8c53-91d1f4f0a2b7",
    numero: "GB-0002",
    criado_em: "2026-11-24T14:00:00.000Z",
    status: "pago",
    quantidade: 1,
    total: 59.9,
  },
];

const problema = (status: number, title: string, detail: string) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail },
});
const NAO_ENCONTRADO = {
  description: "Pedido inexistente, de outra sessão ou com id que não é um uuid.",
  type: ProblemDetailsDto,
  example: problema(404, "Não encontrado", PEDIDO_NAO_ENCONTRADO).value,
};
const NAO_AUTORIZADO = {
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
};
const PARAM_ID = { name: "id", description: "Id (uuid) do pedido.", example: ID };

@ApiTags("Carrinho e Checkout")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({
    summary: "Histórico de pedidos",
    description:
      "Exige login. Lista os pedidos da sessão, do mais novo para o mais antigo. Os usuários de teste " +
      "começam com 2 pedidos pagos (GB-0001 e GB-0002); as contas do cadastro começam sem pedidos. " +
      "`status`: `pago`, `aguardando_pagamento`, `recusado` ou `expirado` (Pix vencido, calculado na leitura " +
      "pelo relógio da sessão).",
  })
  @ApiOkResponse({ description: "Pedidos da sessão.", type: [OrderSummaryDto], example: RESUMOS })
  @ApiUnauthorizedResponse(NAO_AUTORIZADO)
  list(@CurrentSession() session: TestSession): Promise<OrderSummary[]> {
    return this.orders.list(session);
  }

  @Get(":id")
  @ApiOperation({
    summary: "Detalhe do pedido",
    description:
      "Exige login. Itens com o preço pago e o original, subtotal, cupom e desconto, total, pagamento " +
      "(cartão: 4 últimos dígitos e parcelas; Pix: código copia e cola e prazo) e status. Um Pix aguardando " +
      "depois do prazo (30 minutos no relógio da sessão) aparece como `expirado`.",
  })
  @ApiParam(PARAM_ID)
  @ApiOkResponse({
    description: "O pedido.",
    type: OrderDto,
    examples: {
      cartao: { summary: "Cartão aprovado", value: PEDIDO },
      pix: { summary: "Pix aguardando pagamento", value: PEDIDO_PIX },
    },
  })
  @ApiUnauthorizedResponse(NAO_AUTORIZADO)
  @ApiNotFoundResponse(NAO_ENCONTRADO)
  get(@CurrentSession() session: TestSession, @Param("id") id: string): Promise<Order> {
    return this.orders.get(session, id);
  }

  @Post(":id/pix/confirm")
  @ApiPagamentoForaResponse()
  @HttpCode(200)
  @ApiOperation({
    summary: "Confirmar o Pix (simular pagamento)",
    description:
      "Exige login. Simula o pagamento de um Pix aguardando e dentro do prazo: o pedido fica `pago`, os jogos " +
      'entram na biblioteca, o `UMAVEZ` (se usado) é consumido e chega o e-mail "Pedido GB-XXXX confirmado". ' +
      "Pix já pago: devolve o pedido (**200**) sem repetir nada. Pix vencido: **409**. Pedido pago por cartão: **409**.",
  })
  @ApiParam(PARAM_ID)
  @ApiOkResponse({
    description: "Pedido pago.",
    type: OrderDto,
    example: { ...PEDIDO_PIX, status: "pago" },
  })
  @ApiUnauthorizedResponse(NAO_AUTORIZADO)
  @ApiNotFoundResponse(NAO_ENCONTRADO)
  @ApiConflictResponse({
    description: "O Pix expirou, ou o pedido não é Pix.",
    type: ProblemDetailsDto,
    examples: {
      expirado: problema(409, "Conflito", PIX_EXPIRADO),
      cartao: problema(409, "Conflito", NAO_E_PIX),
    },
  })
  confirmPix(
    @CurrentSession() session: TestSession,
    @Param("id") id: string,
    @Req() req: Request,
  ): Promise<Order> {
    return this.orders.confirmPix(session, id, publicOrigin(req));
  }
}
