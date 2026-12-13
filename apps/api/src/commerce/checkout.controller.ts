import { Body, Controller, Headers, HttpStatus, Inject, Post, Req, Res, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { checkoutRequestSchema, type Order, orderSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request, Response } from "express";
import { createZodDto } from "nestjs-zod";
import { isActive } from "../bugs/active";
import {
  ApiPagamentoForaResponse,
  ProblemDetailsDto,
  UNAUTHORIZED_EXAMPLE,
} from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { publicOrigin } from "../common/public-origin";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { INCLUSO_NA_ASSINATURA } from "../subscription/rules";
import {
  CARTAO_VENCIDO,
  CheckoutService,
  DADOS_INVALIDOS,
  PARCELAS_INDISPONIVEIS,
  pixCodigo,
  PRECO_MUDOU,
  RECUSADO_EMISSOR,
  SALDO_INSUFICIENTE,
} from "./checkout.service";
import { CARRINHO_VAZIO } from "./coupons";

class CheckoutRequestDto extends createZodDto(checkoutRequestSchema) {}
class OrderDto extends createZodDto(orderSchema) {}

const CHAVE = "Idempotency-Key";
const CHAVE_MAX = 100;

const COMPRADOR = { nome: "Ana Teste", cpf: "529.982.247-25", email: "qa+compra@exemplo.test" };
const PEDIDO_CARTAO: Order = {
  id: "5f0c2a8e-3b1d-4c6e-9a7f-2d8b4e1c6a90",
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
  comprador_email: COMPRADOR.email,
};
const PEDIDO_PIX: Order = {
  ...PEDIDO_CARTAO,
  status: "aguardando_pagamento",
  pagamento: {
    tipo: "pix",
    codigo: pixCodigo(PEDIDO_CARTAO.id, 7191),
    expira_em: "2026-11-29T15:30:00.000Z",
  },
};
const CARRINHO_NOVO = {
  itens: [
    {
      jogo_id: 1,
      slug: "cavaleiros-da-aurora",
      nome: "Cavaleiros da Aurora",
      preco: 149.9,
      preco_promocional: 99.9,
      em_promocao: false,
      preco_vigente: 149.9,
    },
  ],
  quantidade: 1,
  subtotal: 149.9,
  cupom: null,
  desconto_cupom: 0,
  total: 149.9,
  aviso_cupom: null,
  agora: "2026-12-02T15:00:00.000Z",
};

const problema = (status: number, title: string, detail: string, extra: object = {}) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail, ...extra },
});
const campo = (nome: string, mensagem: string) =>
  problema(422, "Dados inválidos", DADOS_INVALIDOS, { errors: [{ campo: nome, mensagem }] });

@ApiTags("Carrinho e Checkout")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("checkout")
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post()
  @ApiPagamentoForaResponse()
  @ApiOperation({
    summary: "Finalizar a compra",
    description:
      "Exige login. Cria o pedido com os itens e o cupom do carrinho, calculados no servidor. Pagamento " +
      "fictício: cartões `4000 0000 0000 0002` (recusado pelo emissor) e `4000 0000 0000 9995` (saldo " +
      "insuficiente) recusam com **402**, e o pedido fica `recusado` no histórico, com o carrinho igual. Qualquer " +
      "outro número válido aprova: o pedido fica `pago`, os jogos entram na biblioteca, o carrinho esvazia e " +
      'chega o e-mail "Pedido GB-XXXX confirmado". Pix: o pedido fica `aguardando_pagamento` por 30 minutos no ' +
      'relógio da sessão, o carrinho esvazia e chega o e-mail "Pague seu Pix: pedido GB-XXXX". Os e-mails vão ' +
      "para `comprador.email`. O cartão vale até o último dia do mês da validade, no relógio da sessão. Parcelas " +
      "de 1x a 6x sem juros, com parcela mínima de R$ 10,00. `total_esperado` é o total que a tela mostrou: se o " +
      "servidor calcular outro, responde **409** com o carrinho novo em `carrinho` e não cria pedido. O número " +
      "completo do cartão e o CVV não são gravados. Com a mesma `Idempotency-Key`, devolve o mesmo resultado " +
      "(**200** com o mesmo pedido, ou o mesmo 402), sem cobrar de novo.",
  })
  @ApiHeader({
    name: CHAVE,
    required: true,
    description:
      "Chave única da tentativa de pagamento (1 a 100 caracteres), gerada pelo cliente, por exemplo um uuid. " +
      "Reenviar a mesma chave na mesma sessão não cria outro pedido.",
    example: "6b1f8a52-0f7e-4f0e-8d0c-1a2b3c4d5e6f",
  })
  @ApiBody({
    type: CheckoutRequestDto,
    examples: {
      cartao: {
        summary: "Cartão de crédito",
        value: {
          comprador: COMPRADOR,
          pagamento: {
            tipo: "cartao",
            numero: "4111 1111 1111 1111",
            nome: "ANA TESTE",
            validade: "12/30",
            cvv: "123",
            parcelas: 2,
          },
          total_esperado: 71.91,
        },
      },
      pix: {
        summary: "Pix",
        value: { comprador: COMPRADOR, pagamento: { tipo: "pix" }, total_esperado: 71.91 },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Pedido criado.",
    type: OrderDto,
    examples: {
      cartao: { summary: "Cartão aprovado", value: PEDIDO_CARTAO },
      pix: { summary: "Pix aguardando pagamento", value: PEDIDO_PIX },
    },
  })
  @ApiOkResponse({
    description: "A mesma `Idempotency-Key` de novo: o mesmo pedido, sem cobrar de novo.",
    type: OrderDto,
    example: PEDIDO_CARTAO,
  })
  @ApiResponse({
    status: HttpStatus.PAYMENT_REQUIRED,
    description: "Cartão recusado. O pedido fica `recusado` e o carrinho continua igual.",
    type: ProblemDetailsDto,
    examples: {
      emissor: problema(402, "Pagamento recusado", RECUSADO_EMISSOR),
      saldo: problema(402, "Pagamento recusado", SALDO_INSUFICIENTE),
    },
  })
  @ApiConflictResponse({
    description:
      "Carrinho vazio, aluguel ou renovação de jogo incluso na assinatura com acesso, ou o total mudou (o " +
      "carrinho novo vem em `carrinho`; nenhum pedido é criado).",
    type: ProblemDetailsDto,
    examples: {
      vazio: problema(409, "Conflito", CARRINHO_VAZIO),
      precoMudou: problema(409, "Conflito", PRECO_MUDOU, { carrinho: CARRINHO_NOVO }),
      inclusoNaAssinatura: problema(409, "Conflito", INCLUSO_NA_ASSINATURA),
    },
  })
  @ApiUnprocessableEntityResponse({
    description:
      "Corpo inválido (campo a campo em `errors`), cartão vencido, parcelas abaixo do mínimo ou sem `Idempotency-Key`.",
    type: ProblemDetailsDto,
    examples: {
      vencido: campo("pagamento.validade", CARTAO_VENCIDO),
      parcelas: campo("pagamento.parcelas", PARCELAS_INDISPONIVEIS),
      cpf: campo("comprador.cpf", "CPF inválido."),
      semChave: campo(CHAVE, `Informe o cabeçalho ${CHAVE}.`),
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  async create(
    @Body() body: CheckoutRequestDto,
    @Headers("idempotency-key") key: string | undefined,
    @CurrentSession() session: TestSession,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Order> {
    // ⚠️ Bug proposital (INC_PEDIDO_FANTASMA): no pagamento_fora, o IncidentMiddleware deixa o checkout chegar
    // aqui; ele grava um pedido recusado e responde o mesmo 503.
    if (req.incidente?.pagamentoFora) return this.checkout.pedidoFantasma(session, body);
    if (!key) throw invalidKey(`Informe o cabeçalho ${CHAVE}.`);
    if (key.length > CHAVE_MAX) throw invalidKey(`${CHAVE} pode ter no máximo ${CHAVE_MAX} caracteres.`);

    const { order, criado } = await this.checkout.checkout(session, key, body, publicOrigin(req));
    // ⚠️ Bug proposital (CHK_STATUS_201_VIRA_200): responde 200 ao criar o pedido.
    const bug = isActive(session, "CHK_STATUS_201_VIRA_200", this.env);
    res.status(criado && !bug ? HttpStatus.CREATED : HttpStatus.OK);
    return order;
  }
}

const invalidKey = (mensagem: string) =>
  new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [{ campo: CHAVE, mensagem }]);
