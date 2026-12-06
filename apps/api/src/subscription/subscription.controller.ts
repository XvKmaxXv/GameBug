import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type Subscription,
  type SubscriptionResult,
  createSubscriptionSchema,
  subscriptionResultSchema,
  subscriptionSchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { DADOS_INVALIDOS } from "../commerce/checkout.service";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import {
  CARTAO_VENCIDO,
  JA_TEM_ASSINATURA,
  RECUSADO_EMISSOR,
  SALDO_INSUFICIENTE,
  SEM_ASSINATURA,
  TESTE_JA_USADO,
} from "./rules";
import { SubscriptionService } from "./subscription.service";

class CreateSubscriptionDto extends createZodDto(createSubscriptionSchema) {}
class SubscriptionDto extends createZodDto(subscriptionSchema) {}
class SubscriptionResultDto extends createZodDto(subscriptionResultSchema) {}

const CARTAO = { numero: "4111 1111 1111 1111", nome: "ANA TESTE", validade: "12/30", cvv: "123" };

const EM_TESTE: Subscription = {
  id: "3d6f1b2a-8c4e-4f7a-9b1d-5e2c7a9f0b13",
  plano: "premium",
  status: "teste",
  iniciada_em: "2026-12-05",
  teste_ate: "2026-12-11",
  periodo_inicio: "2026-12-05",
  periodo_fim: "2026-12-11",
  proxima_cobranca: { data: "2026-12-12", valor: 49.9, plano: "premium" },
  dia_ancora: 12,
  acesso_ate: null,
  downgrade_para: null,
  pendente_desde: null,
  motivo_recusa: null,
  encerrada_em: null,
  cartao: { final: "1111", validade: "12/30" },
  hoje: "2026-12-05",
};
const ATIVA: Subscription = {
  ...EM_TESTE,
  plano: "basico",
  status: "ativa",
  iniciada_em: "2027-01-31",
  teste_ate: null,
  periodo_inicio: "2027-01-31",
  periodo_fim: "2027-02-27",
  proxima_cobranca: { data: "2027-02-28", valor: 29.9, plano: "basico" },
  dia_ancora: 31,
  hoje: "2027-01-31",
};
const PENDENTE: Subscription = {
  ...ATIVA,
  status: "pendente",
  proxima_cobranca: null,
  pendente_desde: "2027-02-28",
  motivo_recusa: RECUSADO_EMISSOR,
  cartao: { final: "0341", validade: "12/30" },
  hoje: "2027-03-01",
};
const SEM_TESTE: SubscriptionResult = {
  assinatura: ATIVA,
  cobranca: {
    id: "8a2e4c6b-1d3f-4a5b-9c7d-0e1f2a3b4c5d",
    numero: "AS-0001",
    data: "2027-01-31T13:00:00.000Z",
    tipo: "assinatura",
    plano: "basico",
    valor: 29.9,
    status: "aprovada",
    motivo: null,
    cartao_final: "1111",
  },
};

const problema = (status: number, title: string, detail: string, extra: object = {}) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail, ...extra },
});
const campo = (nome: string, mensagem: string) =>
  problema(422, "Dados inválidos", DADOS_INVALIDOS, { errors: [{ campo: nome, mensagem }] });
const naoAutenticado = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Assinatura")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("subscription")
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get()
  @ApiOperation({
    summary: "Ver a assinatura",
    description:
      "Exige login. A assinatura atual: a não encerrada, ou a última encerrada. Antes de responder, processa em " +
      "ordem as datas já chegadas no relógio da sessão: a cobrança da renovação no cartão salvo às 00:00 " +
      "(Brasília) do dia de cobrança (aprovada → `ativa` e novo período; recusada → `pendente`), o fim do " +
      "cancelamento (`encerrada`) e o fim da pendência, 7 dias depois da recusa (`encerrada`). " +
      "`proxima_cobranca` é null na cancelada, na pendente e na encerrada; `acesso_ate` só na cancelada; " +
      "`pendente_desde` e `motivo_recusa` só na pendente. `hoje` é o dia de Brasília do relógio da sessão.",
  })
  @ApiOkResponse({
    description: "A assinatura.",
    type: SubscriptionDto,
    examples: {
      teste: { summary: "No teste grátis", value: EM_TESTE },
      ativa: { summary: "Ativa", value: ATIVA },
      pendente: { summary: "Renovação recusada", value: PENDENTE },
    },
  })
  @ApiNotFoundResponse({
    description: "A caixa de areia nunca assinou.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", SEM_ASSINATURA).value,
  })
  @naoAutenticado
  get(@CurrentSession() session: TestSession): Promise<Subscription> {
    return this.subscriptions.current(session);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Assinar",
    description:
      "Exige login. Com `teste_gratis: true`: status `teste`, sem cobrança; o teste cobre hoje e os 6 dias " +
      "seguintes, e a primeira cobrança é às 00:00 (Brasília) de hoje + 7 (o dia âncora é o dessa data). O teste " +
      "vale uma vez por caixa de areia, só para quem nunca assinou nela (o reset devolve). O cartão é verificado " +
      "mas não cobrado. Sem teste: cobra o plano na hora (cobrança `AS-XXXX` do tipo `assinatura`); aprovado → " +
      "`ativa`, período de hoje até a véspera do mesmo dia do mês seguinte (no mês sem esse dia, o último dia do " +
      "mês), e o dia âncora é o de hoje. Cartões: `4000 0000 0000 0002` (recusado pelo emissor) e " +
      "`4000 0000 0000 9995` (saldo insuficiente) recusam com **402** e nada é criado; `4000 0000 0000 0341` " +
      "aprova agora mas recusa toda cobrança no cartão salvo (as renovações); qualquer outro número válido " +
      "aprova. O cartão vale até o último dia do mês da validade, no relógio da sessão. Só o final e a validade " +
      "do cartão são guardados, nunca o número inteiro nem o CVV.",
  })
  @ApiBody({
    type: CreateSubscriptionDto,
    examples: {
      teste: {
        summary: "Premium com teste grátis",
        value: { plano: "premium", teste_gratis: true, cartao: CARTAO },
      },
      semTeste: {
        summary: "Básico sem teste grátis",
        value: { plano: "basico", teste_gratis: false, cartao: CARTAO },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Assinatura criada; `cobranca` é null no teste grátis.",
    type: SubscriptionResultDto,
    examples: {
      teste: { summary: "Com teste grátis", value: { assinatura: EM_TESTE, cobranca: null } },
      semTeste: { summary: "Sem teste grátis", value: SEM_TESTE },
    },
  })
  @ApiResponse({
    status: HttpStatus.PAYMENT_REQUIRED,
    description: "Cartão recusado. Nada é criado.",
    type: ProblemDetailsDto,
    examples: {
      emissor: problema(402, "Pagamento recusado", RECUSADO_EMISSOR),
      saldo: problema(402, "Pagamento recusado", SALDO_INSUFICIENTE),
    },
  })
  @ApiConflictResponse({
    description: "Já tem assinatura não encerrada, ou pediu o teste grátis depois de já ter assinado.",
    type: ProblemDetailsDto,
    examples: {
      jaTem: problema(409, "Conflito", JA_TEM_ASSINATURA),
      testeUsado: problema(409, "Conflito", TESTE_JA_USADO),
    },
  })
  @ApiUnprocessableEntityResponse({
    description:
      "Corpo inválido (campo a campo em `errors`): plano fora de `basico`/`premium`, `teste_gratis` não " +
      "booleano, cartão com formato inválido (as regras do checkout) ou vencido.",
    type: ProblemDetailsDto,
    examples: {
      plano: campo("plano", "Escolha o plano basico ou premium."),
      numero: campo("cartao.numero", "Número de cartão inválido."),
      vencido: campo("cartao.validade", CARTAO_VENCIDO),
    },
  })
  @naoAutenticado
  subscribe(
    @Body() body: CreateSubscriptionDto,
    @CurrentSession() session: TestSession,
  ): Promise<SubscriptionResult> {
    return this.subscriptions.subscribe(session, body);
  }
}
