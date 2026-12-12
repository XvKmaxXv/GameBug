import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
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
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type Charge,
  type Subscription,
  type SubscriptionResult,
  changePlanSchema,
  chargeSchema,
  createSubscriptionSchema,
  subscriptionResultSchema,
  subscriptionSchema,
  updateCardSchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { DADOS_INVALIDOS } from "../commerce/cards";
import {
  ApiPagamentoForaResponse,
  ProblemDetailsDto,
  UNAUTHORIZED_EXAMPLE,
} from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import {
  ASSINATURA_TERMINOU,
  CARTAO_VENCIDO,
  JA_CANCELADA,
  JA_TEM_ASSINATURA,
  MESMO_PLANO,
  PAGUE_PENDENCIA,
  REATIVE_ANTES,
  RECUSADO_EMISSOR,
  SALDO_INSUFICIENTE,
  SEM_ASSINATURA,
  SEM_PENDENCIA,
  SO_CANCELADA_REATIVA,
  TESTE_JA_USADO,
} from "./rules";
import { SubscriptionService } from "./subscription.service";

class CreateSubscriptionDto extends createZodDto(createSubscriptionSchema) {}
class SubscriptionDto extends createZodDto(subscriptionSchema) {}
class SubscriptionResultDto extends createZodDto(subscriptionResultSchema) {}
class ChangePlanDto extends createZodDto(changePlanSchema) {}
class UpdateCardDto extends createZodDto(updateCardSchema) {}
class ChargeDto extends createZodDto(chargeSchema) {}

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
const semAssinatura = ApiNotFoundResponse({
  description: "A caixa de areia nunca assinou.",
  type: ProblemDetailsDto,
  example: problema(404, "Não encontrado", SEM_ASSINATURA).value,
});

/** Básico assinado em 01/12/2027 (período de 31 dias), upgrade em 22/12 com 10 dias restantes. */
const UPGRADE: SubscriptionResult = {
  assinatura: {
    ...ATIVA,
    plano: "premium",
    iniciada_em: "2027-12-01",
    periodo_inicio: "2027-12-01",
    periodo_fim: "2027-12-31",
    proxima_cobranca: { data: "2028-01-01", valor: 49.9, plano: "premium" },
    dia_ancora: 1,
    hoje: "2027-12-22",
  },
  cobranca: {
    ...SEM_TESTE.cobranca!,
    numero: "AS-0002",
    data: "2027-12-22T18:00:00.000Z",
    tipo: "upgrade",
    plano: "premium",
    valor: 6.45,
  },
};
const PREMIUM_ATIVA = UPGRADE.assinatura;
const DOWNGRADE: SubscriptionResult = {
  assinatura: {
    ...PREMIUM_ATIVA,
    proxima_cobranca: { data: "2028-01-01", valor: 29.9, plano: "basico" },
    downgrade_para: "basico",
  },
  cobranca: null,
};
const CANCELADA: Subscription = {
  ...PREMIUM_ATIVA,
  status: "cancelada",
  proxima_cobranca: null,
  acesso_ate: "2027-12-31",
};
const ENCERRADA: Subscription = {
  ...PENDENTE,
  status: "encerrada",
  pendente_desde: null,
  motivo_recusa: null,
  encerrada_em: "2027-03-01",
};
/** A pendência de 28/02/2027 paga em 01/03 (trocando o cartão ou com "Pagar agora"). */
const PENDENCIA_PAGA: SubscriptionResult = {
  assinatura: {
    ...ATIVA,
    periodo_inicio: "2027-02-28",
    periodo_fim: "2027-03-30",
    proxima_cobranca: { data: "2027-03-31", valor: 29.9, plano: "basico" },
    hoje: "2027-03-01",
  },
  cobranca: {
    ...SEM_TESTE.cobranca!,
    numero: "AS-0003",
    data: "2027-03-01T12:00:00.000Z",
    tipo: "pendencia",
  },
};
const CARTAO_TROCADO: SubscriptionResult = {
  assinatura: { ...ATIVA, cartao: { final: "4444", validade: "08/31" } },
  cobranca: null,
};
const HISTORICO: Charge[] = [
  {
    ...UPGRADE.cobranca!,
    numero: "AS-0003",
    data: "2028-01-01T03:00:00.000Z",
    tipo: "renovacao",
    valor: 49.9,
  },
  UPGRADE.cobranca!,
  { ...SEM_TESTE.cobranca!, data: "2027-12-01T13:00:00.000Z" },
];
const recusado = {
  emissor: problema(402, "Pagamento recusado", RECUSADO_EMISSOR),
  saldo: problema(402, "Pagamento recusado", SALDO_INSUFICIENTE),
};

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
  @ApiPagamentoForaResponse()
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

  @Patch()
  @ApiPagamentoForaResponse()
  @ApiOperation({
    summary: "Mudar de plano",
    description:
      "Exige login. **Upgrade** (Básico → Premium): em `ativa` vale na hora e cobra no cartão salvo a diferença " +
      "proporcional aos dias restantes do período, `(4990 − 2990) × dias_restantes ÷ dias_no_periodo` centavos, " +
      "arredondado ao centavo com meio centavo para cima (dias restantes contam hoje; o período vai do " +
      "`periodo_inicio` à véspera da próxima cobrança). A próxima cobrança e a âncora não mudam, e a próxima já " +
      "é do Premium. O cartão salvo segue a regra de assinar: só recusa se estiver vencido (**402** " +
      '"Cartão vencido.", e nada muda). Em `teste`, vale na hora sem cobrança e o fim do teste não muda. ' +
      "**Downgrade** (Premium → Básico): em `ativa`, fica agendado para a próxima cobrança (`downgrade_para`), " +
      "sem reembolso; em `teste`, vale na hora. Pedir o plano atual com downgrade agendado desfaz o " +
      "agendamento, sem cobrança. `cobranca` só vem no upgrade em `ativa`.",
  })
  @ApiBody({
    type: ChangePlanDto,
    examples: {
      upgrade: { summary: "Upgrade para o Premium", value: { plano: "premium" } },
      downgrade: { summary: "Downgrade para o Básico", value: { plano: "basico" } },
    },
  })
  @ApiOkResponse({
    description: "Plano trocado (ou downgrade agendado ou desfeito).",
    type: SubscriptionResultDto,
    examples: {
      upgrade: { summary: "Upgrade com 10 de 31 dias restantes", value: UPGRADE },
      downgrade: { summary: "Downgrade agendado", value: DOWNGRADE },
      desfeito: { summary: "Downgrade desfeito", value: { assinatura: PREMIUM_ATIVA, cobranca: null } },
    },
  })
  @ApiResponse({
    status: HttpStatus.PAYMENT_REQUIRED,
    description: "Upgrade com o cartão salvo vencido. Nada muda.",
    type: ProblemDetailsDto,
    example: problema(402, "Pagamento recusado", CARTAO_VENCIDO).value,
  })
  @ApiConflictResponse({
    description: "Mesmo plano sem nada agendado, assinatura pendente, cancelada ou encerrada.",
    type: ProblemDetailsDto,
    examples: {
      mesmo: problema(409, "Conflito", MESMO_PLANO),
      pendente: problema(409, "Conflito", PAGUE_PENDENCIA),
      cancelada: problema(409, "Conflito", REATIVE_ANTES),
      encerrada: problema(409, "Conflito", ASSINATURA_TERMINOU),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "Plano fora de `basico`/`premium`.",
    type: ProblemDetailsDto,
    example: campo("plano", "Escolha o plano basico ou premium.").value,
  })
  @semAssinatura
  @naoAutenticado
  changePlan(
    @Body() body: ChangePlanDto,
    @CurrentSession() session: TestSession,
  ): Promise<SubscriptionResult> {
    return this.subscriptions.changePlan(session, body.plano);
  }

  @Delete()
  @ApiOperation({
    summary: "Cancelar a assinatura",
    description:
      "Exige login. Em `ativa` ou `teste`: status `cancelada`, com acesso até a véspera da próxima cobrança " +
      "(`acesso_ate`); nada mais é cobrado e um downgrade agendado é descartado. Ao chegar a data, vira " +
      "`encerrada`, sem cobrança. Em `pendente`: `encerrada` na hora.",
  })
  @ApiOkResponse({
    description: "A assinatura cancelada (ou encerrada, se estava pendente).",
    type: SubscriptionDto,
    examples: {
      cancelada: { summary: "Cancelada, com acesso até o fim do período", value: CANCELADA },
      encerrada: { summary: "Estava pendente: encerrada na hora", value: ENCERRADA },
    },
  })
  @ApiConflictResponse({
    description: "Já cancelada ou encerrada.",
    type: ProblemDetailsDto,
    example: problema(409, "Conflito", JA_CANCELADA).value,
  })
  @semAssinatura
  @naoAutenticado
  cancel(@CurrentSession() session: TestSession): Promise<Subscription> {
    return this.subscriptions.cancel(session);
  }

  @Post("reactivate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Reativar a assinatura",
    description:
      "Exige login. Só em `cancelada`, antes do fim do período: volta ao status de antes do cancelamento " +
      "(`ativa` ou `teste`), com as mesmas datas, sem cobrança. O downgrade descartado no cancelamento não volta.",
  })
  @ApiOkResponse({ description: "A assinatura reativada.", type: SubscriptionDto, example: PREMIUM_ATIVA })
  @ApiConflictResponse({
    description: "A assinatura não está cancelada (inclusive se o fim do período já chegou e ela encerrou).",
    type: ProblemDetailsDto,
    example: problema(409, "Conflito", SO_CANCELADA_REATIVA).value,
  })
  @semAssinatura
  @naoAutenticado
  reactivate(@CurrentSession() session: TestSession): Promise<Subscription> {
    return this.subscriptions.reactivate(session);
  }

  @Put("card")
  @ApiPagamentoForaResponse()
  @ApiOperation({
    summary: "Trocar o cartão",
    description:
      "Exige login. Em `teste`, `ativa`, `cancelada` ou `pendente`. O cartão novo é verificado como ao assinar: " +
      "`4000 0000 0000 0002` e `4000 0000 0000 9995` recusam com **402** e o cartão antigo continua; " +
      "`4000 0000 0000 0341` aprova, mas recusa as próximas cobranças no cartão salvo. Em `pendente`, trocar o " +
      "cartão paga a pendência na hora com o cartão novo (cobrança `pendencia` pelo preço cheio do plano): " +
      "aprovado → `ativa`, com o período do ciclo que estava pendente (mesma âncora e mesma próxima cobrança). " +
      "Recusado → 402, continua `pendente`, o cartão não é trocado e nada entra no histórico. `cobranca` só vem " +
      "quando pagou a pendência.",
  })
  @ApiBody({
    type: UpdateCardDto,
    examples: { cartao: { summary: "Cartão novo", value: { cartao: CARTAO } } },
  })
  @ApiOkResponse({
    description: "Cartão trocado.",
    type: SubscriptionResultDto,
    examples: {
      trocado: { summary: "Cartão trocado", value: CARTAO_TROCADO },
      pendencia: { summary: "Estava pendente: pendência paga", value: PENDENCIA_PAGA },
    },
  })
  @ApiResponse({
    status: HttpStatus.PAYMENT_REQUIRED,
    description: "Cartão novo recusado. O cartão antigo continua.",
    type: ProblemDetailsDto,
    examples: recusado,
  })
  @ApiConflictResponse({
    description: "A assinatura está encerrada.",
    type: ProblemDetailsDto,
    example: problema(409, "Conflito", ASSINATURA_TERMINOU).value,
  })
  @ApiUnprocessableEntityResponse({
    description: "Cartão com formato inválido (as regras do checkout) ou vencido, campo a campo em `errors`.",
    type: ProblemDetailsDto,
    examples: {
      numero: campo("cartao.numero", "Número de cartão inválido."),
      vencido: campo("cartao.validade", CARTAO_VENCIDO),
    },
  })
  @semAssinatura
  @naoAutenticado
  updateCard(
    @Body() body: UpdateCardDto,
    @CurrentSession() session: TestSession,
  ): Promise<SubscriptionResult> {
    return this.subscriptions.updateCard(session, body.cartao);
  }

  @Post("retry")
  @ApiPagamentoForaResponse()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Pagar agora",
    description:
      "Exige login. Só em `pendente`: cobra de novo a pendência no cartão salvo (cobrança `pendencia` pelo " +
      "preço cheio do plano), com as regras das renovações: o `4000 0000 0000 0341` salvo recusa " +
      '("Pagamento recusado pelo emissor.") e o cartão vencido hoje também ("Cartão vencido."). Aprovado → ' +
      "`ativa`, como ao trocar o cartão. Recusado → **402**, continua `pendente`, e a cobrança recusada entra " +
      "no histórico.",
  })
  @ApiOkResponse({ description: "Pendência paga.", type: SubscriptionResultDto, example: PENDENCIA_PAGA })
  @ApiResponse({
    status: HttpStatus.PAYMENT_REQUIRED,
    description: "Cartão salvo recusado. A cobrança recusada fica no histórico.",
    type: ProblemDetailsDto,
    examples: {
      emissor: recusado.emissor,
      vencido: problema(402, "Pagamento recusado", CARTAO_VENCIDO),
    },
  })
  @ApiConflictResponse({
    description: "A assinatura não está pendente.",
    type: ProblemDetailsDto,
    example: problema(409, "Conflito", SEM_PENDENCIA).value,
  })
  @semAssinatura
  @naoAutenticado
  retry(@CurrentSession() session: TestSession): Promise<SubscriptionResult> {
    return this.subscriptions.retry(session);
  }

  @Get("charges")
  @ApiOperation({
    summary: "Histórico de cobranças",
    description:
      "Exige login. As cobranças da caixa de areia (de todas as assinaturas), da mais nova para a mais antiga, " +
      'numeradas `AS-XXXX`. Ficam no histórico as cobranças no cartão salvo (renovação e "Pagar agora"), ' +
      "aprovadas ou recusadas, e as com cartão digitado (assinar, upgrade, trocar o cartão pagando a " +
      "pendência) só quando aprovadas. `valor` em reais; `data` é o instante da cobrança (a renovação, 00:00 " +
      "de Brasília do dia de cobrança). Lista vazia se nunca houve cobrança.",
  })
  @ApiOkResponse({ description: "As cobranças.", type: ChargeDto, isArray: true, example: HISTORICO })
  @naoAutenticado
  charges(@CurrentSession() session: TestSession): Promise<Charge[]> {
    return this.subscriptions.charges(session);
  }
}
