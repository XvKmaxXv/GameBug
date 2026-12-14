// ⚠️ Os ramos SUB_TESTE_COBRA_CEDO, SUB_ANCORA_DERIVA, SUB_TESTE_REPETIDO, SUB_ASSINAR_LENTO,
// SUB_VALOR_EM_CENTAVOS, SUB_UPGRADE_SEM_PROPORCIONAL, SUB_DOWNGRADE_IMEDIATO, SUB_CANCELA_CORTA_ACESSO e
// SUB_ALUGA_JOGO_DO_PLANO são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { HttpStatus, Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import {
  type Charge,
  type CreateSubscription,
  type Library,
  PENDING_DAYS,
  type Plan,
  PLAN_NAME,
  PLAN_PRICE,
  type PlanInfo,
  PLANS,
  type Subscription,
  type SubscriptionCard,
  type SubscriptionResult,
  TRIAL_DAYS,
  addDays,
  brasiliaDay,
  brasiliaMidnight,
  isExpiryValid,
  nextChargeDay,
  parseExpiry,
  planIncludes,
  periodDays,
  prorate,
  remainingDays,
  trialEnd,
} from "@gamebug/shared";
import type {
  Prisma,
  SubscriptionCharge,
  Subscription as SubscriptionRow,
  TestSession,
} from "@prisma/client";
import { type BugCode, isActive } from "../bugs/active";
import { GAMES } from "../catalog/data/games";
import { now } from "../clock/clock";
import {
  CARTAO_VENCIDO,
  DADOS_INVALIDOS,
  RECUSADO_EMISSOR,
  cardOutcome,
  isCardExpiredOn,
} from "../commerce/cards";
import { compararNumero } from "../common/numero";
import { ProblemException } from "../common/problem-details.filter";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { IncidentsService } from "../incidents/incidents.service";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import {
  ASSINATURA_TERMINOU,
  INCLUSO_NA_ASSINATURA,
  JA_CANCELADA,
  JA_TEM_ASSINATURA,
  MESMO_PLANO,
  PAGUE_PENDENCIA,
  REATIVE_ANTES,
  SEM_ASSINATURA,
  SEM_PENDENCIA,
  SO_CANCELADA_REATIVA,
  TESTE_JA_USADO,
} from "./rules";

export type { SubscriptionRow };

/** O que a assinatura da sessão dá agora: o plano, se ele abre os jogos e se está com pagamento pendente. */
export interface PlanAccess {
  /** Plano da assinatura não encerrada (null sem assinatura ou com ela encerrada). */
  readonly plano: Plan | null;
  /** `teste`, `ativa` ou `cancelada` dentro do período: os jogos do plano abrem. */
  readonly acesso: boolean;
  /** `pendente`: o plano cobriria o jogo, mas a renovação foi recusada. */
  readonly pendente: boolean;
}

/** Atraso do SUB_ASSINAR_LENTO, em ms. */
export const ATRASO_ASSINAR_MS = 6000;

const reais = (centavos: number) => centavos / 100;
const CATCH_UP_TIMEOUT_MS = 30_000;
const numeroCobranca = (seq: number) => `AS-${String(seq).padStart(4, "0")}`;
const diaDoMes = (dia: string) => Number(dia.slice(8, 10));
const final4 = (numero: string) => numero.replace(/ /g, "").slice(-4);

/** Cartão digitado vencido no relógio da sessão → 422 no campo `cartao.validade` (o formato o schema garantiu). */
function assertNotExpired(validade: string, agora: Date): void {
  if (!isExpiryValid(parseExpiry(validade)!, agora)) {
    throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [
      { campo: "cartao.validade", mensagem: CARTAO_VENCIDO },
    ]);
  }
}

/** Jogos inclusos em cada plano (campo `planos` do catálogo fixo). */
const JOGOS_DO_PLANO: Record<Plan, number> = {
  basico: GAMES.filter((g) => g.planos.includes("basico")).length,
  premium: GAMES.filter((g) => g.planos.includes("premium")).length,
};

/** Os 2 planos sem os campos da sessão: o que `GET /api/plans` devolve sem login. */
export function planosBase(): PlanInfo[] {
  return PLANS.map((id) => ({
    id,
    nome: PLAN_NAME[id],
    preco: reais(PLAN_PRICE[id]),
    jogos_inclusos: JOGOS_DO_PLANO[id],
    teste_gratis_dias: TRIAL_DAYS,
  }));
}

/** Assinatura na resposta da API. `agora` é `now(session)`. */
export function toSubscription(row: SubscriptionRow, agora: Date): Subscription {
  const cobra = row.status === "teste" || row.status === "ativa";
  const proximoPlano = (row.downgradePara ?? row.plano) as Plan;
  const pendente = row.status === "pendente";
  return {
    id: row.id,
    plano: row.plano as Plan,
    status: row.status,
    iniciada_em: brasiliaDay(row.iniciadaEm),
    teste_ate: row.testeAte,
    periodo_inicio: row.periodoInicio,
    periodo_fim: addDays(row.proximaCobranca, -1),
    proxima_cobranca: cobra
      ? { data: row.proximaCobranca, valor: reais(PLAN_PRICE[proximoPlano]), plano: proximoPlano }
      : null,
    dia_ancora: row.diaAncora,
    acesso_ate: row.status === "cancelada" ? addDays(row.proximaCobranca, -1) : null,
    downgrade_para: row.downgradePara as Plan | null,
    pendente_desde: pendente ? row.pendenteDesde : null,
    motivo_recusa: pendente ? row.motivoRecusa : null,
    encerrada_em: row.encerradaEm,
    cartao: { final: row.cartaoFinal, validade: row.cartaoValidade },
    hoje: brasiliaDay(agora),
  };
}

/** Cobrança na resposta da API. */
export function toCharge(row: SubscriptionCharge): Charge {
  return {
    id: row.id,
    numero: row.numero,
    data: row.data.toISOString(),
    tipo: row.tipo as Charge["tipo"],
    plano: row.plano as Plan,
    valor: reais(row.valorCentavos),
    status: row.status as Charge["status"],
    motivo: row.motivo,
    cartao_final: row.cartaoFinal,
  };
}

/**
 * Assinatura (docs/produto/07-assinatura.md): planos, assinar e a renovação automática pelo relógio da sessão.
 * Toda leitura primeiro "alcança" o relógio (`catchUp`), processando em ordem as datas que já chegaram.
 */
@Injectable()
export class SubscriptionService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sandbox: SandboxRegistry,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly incidents: IncidentsService,
  ) {}

  /** Reset da caixa de areia: apaga cobranças e assinaturas (o teste grátis volta a valer). */
  onModuleInit(): void {
    this.sandbox.register("assinatura", async (session) => {
      const where = { sessionId: session.id };
      await this.prisma.$transaction([
        this.prisma.subscriptionCharge.deleteMany({ where }),
        this.prisma.subscription.deleteMany({ where }),
      ]);
    });
  }

  private bug(session: TestSession, code: BugCode): boolean {
    return isActive(session, code, this.env);
  }

  /**
   * Processa, em ordem, os eventos vencidos da assinatura não encerrada da sessão (cobrança da renovação,
   * fim do cancelamento, fim da pendência). A linha fica travada (`FOR UPDATE`): leituras simultâneas não
   * cobram o mesmo ciclo duas vezes. Devolve a assinatura depois do alcance (pode ter virado `encerrada`),
   * ou null se não havia assinatura não encerrada.
   */
  async catchUp(session: TestSession, db?: Prisma.TransactionClient): Promise<SubscriptionRow | null> {
    // O avanço máximo do relógio (10 anos) dá até ~120 renovações, cerca de 0,5 s; o tempo maior que o padrão
    // (5 s) é folga para uma máquina lenta, e não um P2028 (500) no meio do alcance.
    if (!db)
      return this.prisma.$transaction((tx) => this.catchUp(session, tx), { timeout: CATCH_UP_TIMEOUT_MS });
    const [travada] = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM subscriptions
      WHERE session_id = ${session.id}::uuid AND status <> 'encerrada'
      FOR UPDATE`;
    if (!travada) return null;
    let row = await db.subscription.findUniqueOrThrow({ where: { id: travada.id } });
    // Cobranças esperam o fim do incidente: a próxima leitura depois dele cobra com as mesmas datas.
    // Conferido aqui, com a linha já travada e pelo cliente da transação (sem pedir outra conexão do pool):
    // um incidente que começou enquanto esta chamada esperava a trava já vale para ela.
    if (await this.incidents.chargesHeld(session.id, db)) return row;
    const agora = now(session);
    const chegou = (dia: string) => brasiliaMidnight(dia).getTime() <= agora.getTime();

    for (;;) {
      if ((row.status === "teste" || row.status === "ativa") && chegou(row.proximaCobranca)) {
        row = await this.renew(db, session, row);
      } else if (row.status === "cancelada" && chegou(row.proximaCobranca)) {
        row = await db.subscription.update({
          where: { id: row.id },
          data: { status: "encerrada", encerradaEm: row.proximaCobranca },
        });
      } else if (
        row.status === "pendente" &&
        row.pendenteDesde !== null &&
        chegou(addDays(row.pendenteDesde, PENDING_DAYS))
      ) {
        row = await db.subscription.update({
          where: { id: row.id },
          data: {
            status: "encerrada",
            encerradaEm: addDays(row.pendenteDesde, PENDING_DAYS),
            pendenteDesde: null,
            motivoRecusa: null,
          },
        });
      } else {
        return row;
      }
    }
  }

  /** Cobrança da renovação no cartão salvo, às 00:00 do dia de cobrança. O downgrade agendado vale antes. */
  private async renew(
    db: Prisma.TransactionClient,
    session: TestSession,
    row: SubscriptionRow,
  ): Promise<SubscriptionRow> {
    const dia = row.proximaCobranca;
    const plano = (row.downgradePara ?? row.plano) as Plan;
    const motivo = row.cartaoRecusaRenovacao
      ? RECUSADO_EMISSOR
      : isCardExpiredOn(row.cartaoValidade, dia)
        ? CARTAO_VENCIDO
        : null;
    await this.addCharge(db, row, {
      data: brasiliaMidnight(dia),
      tipo: "renovacao",
      plano,
      valorCentavos: PLAN_PRICE[plano],
      motivo,
      cartaoFinal: row.cartaoFinal,
    });
    if (motivo) {
      return db.subscription.update({
        where: { id: row.id },
        data: { plano, downgradePara: null, status: "pendente", pendenteDesde: dia, motivoRecusa: motivo },
      });
    }
    // ⚠️ Bug proposital (SUB_ANCORA_DERIVA): a âncora passa a ser o dia efetivamente cobrado; depois de um
    // mês curto (31/01 → 28/02), as próximas ficam no dia 28 em vez de voltar ao 31.
    const ancora = this.bug(session, "SUB_ANCORA_DERIVA") ? diaDoMes(dia) : row.diaAncora;
    return db.subscription.update({
      where: { id: row.id },
      data: {
        plano,
        downgradePara: null,
        status: "ativa",
        periodoInicio: dia,
        proximaCobranca: nextChargeDay(dia, ancora),
        diaAncora: ancora,
        pendenteDesde: null,
        motivoRecusa: null,
      },
    });
  }

  /** Grava uma cobrança com o próximo número `AS-XXXX` da caixa de areia. */
  private async addCharge(
    db: Prisma.TransactionClient,
    row: SubscriptionRow,
    c: {
      data: Date;
      tipo: Charge["tipo"];
      plano: Plan;
      valorCentavos: number;
      motivo: string | null;
      cartaoFinal: string;
    },
  ): Promise<SubscriptionCharge> {
    const n = await db.subscriptionCharge.count({ where: { sessionId: row.sessionId } });
    return db.subscriptionCharge.create({
      data: {
        sessionId: row.sessionId,
        subscriptionId: row.id,
        numero: numeroCobranca(n + 1),
        status: c.motivo ? "recusada" : "aprovada",
        ...c,
      },
    });
  }

  /**
   * Acesso pelo plano (seção 5.9 do spec), depois de alcançar o relógio: `acesso` em `teste`, `ativa` e
   * `cancelada` (o alcance já encerrou a cancelada no fim do período); `pendente` em `pendente`.
   * `db`: a transação de quem já travou a sessão.
   */
  async planAccess(session: TestSession, db?: Prisma.TransactionClient): Promise<PlanAccess> {
    const row = await this.catchUp(session, db);
    if (!row || row.status === "encerrada") return { plano: null, acesso: false, pendente: false };
    const plano = row.plano as Plan;
    if (row.status === "pendente") return { plano, acesso: false, pendente: true };
    // ⚠️ Bug proposital (SUB_CANCELA_CORTA_ACESSO): a cancelada perde o acesso na hora, embora a assinatura
    // diga "Acesso até DD/MM/AAAA".
    if (row.status === "cancelada" && this.bug(session, "SUB_CANCELA_CORTA_ACESSO")) {
      return { plano, acesso: false, pendente: false };
    }
    return { plano, acesso: true, pendente: false };
  }

  /** A aba "Do plano" da biblioteca: os jogos do plano em ordem de nome (vazia sem acesso nem pendência). */
  async planLibrary(session: TestSession): Promise<Library["do_plano"]> {
    const { plano, acesso, pendente } = await this.planAccess(session);
    if (!plano || (!acesso && !pendente)) return { acesso: false, jogos: [] };
    const jogos = GAMES.filter((g) => planIncludes(plano, g.planos))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }))
      .map((g) => ({ jogo_id: g.id, slug: g.slug, nome: g.nome }));
    return { acesso, jogos };
  }

  /**
   * Alugar (carrinho, renovação ou checkout) jogo incluso na assinatura com acesso → 409. Com `pendente`,
   * pode. `jogoIds`: os jogos alugados; `db`: a transação de quem já travou a sessão.
   */
  async assertRentable(
    session: TestSession,
    jogoIds: readonly number[],
    db?: Prisma.TransactionClient,
  ): Promise<void> {
    if (jogoIds.length === 0) return;
    const { plano, acesso } = await this.planAccess(session, db);
    if (!plano || !acesso) return;
    const incluso = GAMES.some((g) => jogoIds.includes(g.id) && planIncludes(plano, g.planos));
    // ⚠️ Bug proposital (SUB_ALUGA_JOGO_DO_PLANO): deixa alugar e pagar um jogo incluso na assinatura.
    if (incluso && !this.bug(session, "SUB_ALUGA_JOGO_DO_PLANO")) {
      throw new ProblemException(HttpStatus.CONFLICT, INCLUSO_NA_ASSINATURA);
    }
  }

  /** Os 2 planos. Com login, `hoje` e `teste_gratis_disponivel` (a sessão nunca assinou). */
  async plans(session?: TestSession): Promise<PlanInfo[]> {
    let extra: Pick<PlanInfo, "hoje" | "teste_gratis_disponivel"> = {};
    if (session) {
      await this.catchUp(session);
      const assinaturas = await this.prisma.subscription.count({ where: { sessionId: session.id } });
      extra = { teste_gratis_disponivel: assinaturas === 0, hoje: brasiliaDay(now(session)) };
    }
    return planosBase().map((p) => ({ ...p, ...extra }));
  }

  /** A assinatura atual: a não encerrada, ou a última encerrada. 404 se a sessão nunca assinou. */
  async current(session: TestSession): Promise<Subscription> {
    const row =
      (await this.catchUp(session)) ??
      (await this.prisma.subscription.findFirst({
        where: { sessionId: session.id },
        orderBy: [{ iniciadaEm: "desc" }, { id: "desc" }],
      }));
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, SEM_ASSINATURA);
    const s = toSubscription(row, now(session));
    // ⚠️ Bug proposital (SUB_VALOR_EM_CENTAVOS): só no GET, `proxima_cobranca.valor` sai em centavos.
    if (s.proxima_cobranca && this.bug(session, "SUB_VALOR_EM_CENTAVOS")) {
      s.proxima_cobranca = { ...s.proxima_cobranca, valor: PLAN_PRICE[s.proxima_cobranca.plano] };
    }
    return s;
  }

  /**
   * Assina, com ou sem teste grátis. A linha da sessão fica travada (`FOR UPDATE`): dois envios simultâneos
   * ficam em fila, e o segundo acha a assinatura do primeiro (409). Recusado → 402 e nada é criado.
   */
  async subscribe(session: TestSession, body: CreateSubscription): Promise<SubscriptionResult> {
    const agora = now(session);
    const hoje = brasiliaDay(agora);
    assertNotExpired(body.cartao.validade, agora);
    const cartao = cardOutcome(body.cartao.numero);

    const { row, charge } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      const atual = await this.catchUp(session, tx);
      if (atual && atual.status !== "encerrada") {
        throw new ProblemException(HttpStatus.CONFLICT, JA_TEM_ASSINATURA);
      }
      // ⚠️ Bug proposital (SUB_TESTE_REPETIDO): só olha as assinaturas não encerradas (conferidas acima),
      // não o histórico: depois de encerrar, o teste grátis vale de novo.
      if (
        body.teste_gratis &&
        !this.bug(session, "SUB_TESTE_REPETIDO") &&
        (await tx.subscription.count({ where: { sessionId: session.id } })) > 0
      ) {
        throw new ProblemException(HttpStatus.CONFLICT, TESTE_JA_USADO);
      }
      if (cartao.recusaImediata) {
        throw new ProblemException(HttpStatus.PAYMENT_REQUIRED, cartao.recusaImediata);
      }

      // Do cartão, só o final, a validade e o resultado das renovações: nunca o número inteiro nem o CVV.
      const base = {
        sessionId: session.id,
        plano: body.plano,
        iniciadaEm: agora,
        periodoInicio: hoje,
        cartaoFinal: final4(body.cartao.numero),
        cartaoValidade: body.cartao.validade,
        cartaoRecusaRenovacao: cartao.recusaRenovacao,
      };
      if (body.teste_gratis) {
        // ⚠️ Bug proposital (SUB_TESTE_COBRA_CEDO): o teste termina em hoje + 5, e a 1ª cobrança cai em
        // hoje + 6, um dia antes.
        const testeAte = this.bug(session, "SUB_TESTE_COBRA_CEDO")
          ? addDays(trialEnd(hoje), -1)
          : trialEnd(hoje);
        const primeira = addDays(testeAte, 1);
        const criada = await tx.subscription.create({
          data: {
            ...base,
            status: "teste",
            testeAte,
            proximaCobranca: primeira,
            diaAncora: diaDoMes(primeira),
          },
        });
        return { row: criada, charge: null };
      }
      const ancora = diaDoMes(hoje);
      const criada = await tx.subscription.create({
        data: { ...base, status: "ativa", proximaCobranca: nextChargeDay(hoje, ancora), diaAncora: ancora },
      });
      const cobranca = await this.addCharge(tx, criada, {
        data: agora,
        tipo: "assinatura",
        plano: body.plano,
        valorCentavos: PLAN_PRICE[body.plano],
        motivo: null,
        cartaoFinal: criada.cartaoFinal,
      });
      return { row: criada, charge: cobranca };
    });

    // ⚠️ Bug proposital (SUB_ASSINAR_LENTO): a assinatura já está gravada, mas a resposta demora 6 s.
    if (this.bug(session, "SUB_ASSINAR_LENTO")) await this.sleep(ATRASO_ASSINAR_MS);
    return { assinatura: toSubscription(row, agora), cobranca: charge ? toCharge(charge) : null };
  }

  /**
   * A assinatura para uma ação, já alcançada e travada: a não encerrada, ou a última encerrada.
   * 404 se a sessão nunca assinou.
   */
  private async forAction(session: TestSession, tx: Prisma.TransactionClient): Promise<SubscriptionRow> {
    const row =
      (await this.catchUp(session, tx)) ??
      (await tx.subscription.findFirst({
        where: { sessionId: session.id },
        orderBy: [{ iniciadaEm: "desc" }, { id: "desc" }],
      }));
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, SEM_ASSINATURA);
    return row;
  }

  /**
   * Upgrade, downgrade ou desfazer o downgrade agendado. O upgrade em `ativa` cobra o proporcional no cartão
   * salvo com a regra "ao assinar" (só o vencido recusa: os cartões de recusa nunca chegam a ser salvos).
   */
  async changePlan(session: TestSession, plano: Plan): Promise<SubscriptionResult> {
    const agora = now(session);
    const hoje = brasiliaDay(agora);
    const { row, charge } = await this.prisma.$transaction(async (tx) => {
      const atual = await this.forAction(session, tx);
      if (atual.status === "pendente") throw new ProblemException(HttpStatus.CONFLICT, PAGUE_PENDENCIA);
      if (atual.status === "cancelada") throw new ProblemException(HttpStatus.CONFLICT, REATIVE_ANTES);
      if (atual.status === "encerrada") throw new ProblemException(HttpStatus.CONFLICT, ASSINATURA_TERMINOU);
      const where = { id: atual.id };

      if (plano === atual.plano) {
        if (atual.downgradePara === null) throw new ProblemException(HttpStatus.CONFLICT, MESMO_PLANO);
        // Desfaz o downgrade agendado, sem cobrança.
        return { row: await tx.subscription.update({ where, data: { downgradePara: null } }), charge: null };
      }
      if (plano === "basico") {
        // ⚠️ Bug proposital (SUB_DOWNGRADE_IMEDIATO): o downgrade em `ativa` vale na hora, em vez de esperar
        // a próxima cobrança.
        const naHora = atual.status === "teste" || this.bug(session, "SUB_DOWNGRADE_IMEDIATO");
        const data = naHora ? { plano, downgradePara: null } : { downgradePara: plano };
        return { row: await tx.subscription.update({ where, data }), charge: null };
      }
      if (atual.status === "teste") {
        return { row: await tx.subscription.update({ where, data: { plano } }), charge: null };
      }
      if (isCardExpiredOn(atual.cartaoValidade, hoje)) {
        throw new ProblemException(HttpStatus.PAYMENT_REQUIRED, CARTAO_VENCIDO);
      }
      const diferenca = PLAN_PRICE.premium - PLAN_PRICE.basico;
      // ⚠️ Bug proposital (SUB_UPGRADE_SEM_PROPORCIONAL): cobra a diferença cheia, sem proporcional aos dias
      // restantes do período.
      const valorCentavos = this.bug(session, "SUB_UPGRADE_SEM_PROPORCIONAL")
        ? diferenca
        : prorate(
            diferenca,
            remainingDays(hoje, atual.proximaCobranca),
            periodDays(atual.periodoInicio, atual.proximaCobranca),
          );
      const cobranca = await this.addCharge(tx, atual, {
        data: agora,
        tipo: "upgrade",
        plano,
        valorCentavos,
        motivo: null,
        cartaoFinal: atual.cartaoFinal,
      });
      return { row: await tx.subscription.update({ where, data: { plano } }), charge: cobranca };
    });
    return { assinatura: toSubscription(row, agora), cobranca: charge ? toCharge(charge) : null };
  }

  /** Cancela: `ativa`/`teste` → `cancelada` até a véspera da próxima cobrança; `pendente` → `encerrada` na hora. */
  async cancel(session: TestSession): Promise<Subscription> {
    const agora = now(session);
    const row = await this.prisma.$transaction(async (tx) => {
      const atual = await this.forAction(session, tx);
      const where = { id: atual.id };
      if (atual.status === "pendente") {
        return tx.subscription.update({
          where,
          // Sem os restos da pendência. A `proximaCobranca` fica: é dela que sai o `periodo_fim`.
          data: {
            status: "encerrada",
            encerradaEm: brasiliaDay(agora),
            pendenteDesde: null,
            motivoRecusa: null,
          },
        });
      }
      if (atual.status === "cancelada" || atual.status === "encerrada") {
        throw new ProblemException(HttpStatus.CONFLICT, JA_CANCELADA);
      }
      return tx.subscription.update({
        where,
        data: { status: "cancelada", statusAntesCancelar: atual.status, downgradePara: null },
      });
    });
    return toSubscription(row, agora);
  }

  /** Reativa a cancelada (antes do fim, garantido pelo alcance): volta ao status anterior, mesmas datas. */
  async reactivate(session: TestSession): Promise<Subscription> {
    const agora = now(session);
    const row = await this.prisma.$transaction(async (tx) => {
      const atual = await this.forAction(session, tx);
      if (atual.status !== "cancelada") {
        throw new ProblemException(HttpStatus.CONFLICT, SO_CANCELADA_REATIVA);
      }
      return tx.subscription.update({
        where: { id: atual.id },
        data: { status: atual.statusAntesCancelar ?? "ativa", statusAntesCancelar: null },
      });
    });
    return toSubscription(row, agora);
  }

  /**
   * Troca o cartão (verificado como ao assinar). Em `pendente`, paga a pendência com o cartão novo; recusado
   * → 402, sem cobrança no histórico e com o cartão antigo mantido.
   */
  async updateCard(session: TestSession, cartao: SubscriptionCard): Promise<SubscriptionResult> {
    const agora = now(session);
    assertNotExpired(cartao.validade, agora);
    const resultado = cardOutcome(cartao.numero);
    const { row, charge } = await this.prisma.$transaction(async (tx) => {
      const atual = await this.forAction(session, tx);
      if (atual.status === "encerrada") throw new ProblemException(HttpStatus.CONFLICT, ASSINATURA_TERMINOU);
      if (resultado.recusaImediata) {
        throw new ProblemException(HttpStatus.PAYMENT_REQUIRED, resultado.recusaImediata);
      }
      const comCartao = await tx.subscription.update({
        where: { id: atual.id },
        data: {
          cartaoFinal: final4(cartao.numero),
          cartaoValidade: cartao.validade,
          cartaoRecusaRenovacao: resultado.recusaRenovacao,
        },
      });
      if (comCartao.status !== "pendente") return { row: comCartao, charge: null };
      return this.payPending(tx, comCartao, agora, null);
    });
    return { assinatura: toSubscription(row, agora), cobranca: charge ? toCharge(charge) : null };
  }

  /**
   * "Pagar agora": cobra de novo a pendência no cartão salvo, com as regras das renovações. A cobrança
   * fica no histórico mesmo recusada; recusada → 402 e continua `pendente`.
   */
  async retry(session: TestSession): Promise<SubscriptionResult> {
    const agora = now(session);
    const hoje = brasiliaDay(agora);
    const { row, charge } = await this.prisma.$transaction(async (tx) => {
      const atual = await this.forAction(session, tx);
      if (atual.status !== "pendente") throw new ProblemException(HttpStatus.CONFLICT, SEM_PENDENCIA);
      const motivo = atual.cartaoRecusaRenovacao
        ? RECUSADO_EMISSOR
        : isCardExpiredOn(atual.cartaoValidade, hoje)
          ? CARTAO_VENCIDO
          : null;
      return this.payPending(tx, atual, agora, motivo);
    });
    // Fora da transação: a cobrança recusada precisa ficar gravada.
    if (charge.status === "recusada") {
      throw new ProblemException(HttpStatus.PAYMENT_REQUIRED, charge.motivo ?? RECUSADO_EMISSOR);
    }
    return { assinatura: toSubscription(row, agora), cobranca: toCharge(charge) };
  }

  /**
   * Cobra a pendência (tipo `pendencia`, preço cheio do plano) no cartão atual da linha. Aprovada → `ativa`
   * com o período do ciclo que estava pendente (mesma âncora e mesma próxima cobrança); recusada → continua
   * `pendente`, com o motivo novo.
   */
  private async payPending(
    tx: Prisma.TransactionClient,
    row: SubscriptionRow,
    agora: Date,
    motivo: string | null,
  ): Promise<{ row: SubscriptionRow; charge: SubscriptionCharge }> {
    const plano = row.plano as Plan;
    const charge = await this.addCharge(tx, row, {
      data: agora,
      tipo: "pendencia",
      plano,
      valorCentavos: PLAN_PRICE[plano],
      motivo,
      cartaoFinal: row.cartaoFinal,
    });
    const where = { id: row.id };
    if (motivo)
      return { row: await tx.subscription.update({ where, data: { motivoRecusa: motivo } }), charge };
    // Na pendente, `proximaCobranca` é o dia da cobrança recusada: ele abre o período pago agora.
    const inicio = row.proximaCobranca;
    const paga = await tx.subscription.update({
      where,
      data: {
        status: "ativa",
        periodoInicio: inicio,
        proximaCobranca: nextChargeDay(inicio, row.diaAncora),
        pendenteDesde: null,
        motivoRecusa: null,
      },
    });
    return { row: paga, charge };
  }

  /** Cobranças da caixa de areia, da mais nova para a mais antiga. */
  async charges(session: TestSession): Promise<Charge[]> {
    await this.catchUp(session);
    const rows = await this.prisma.subscriptionCharge.findMany({
      where: { sessionId: session.id },
    });
    return rows.sort((a, b) => compararNumero(b.numero, a.numero)).map(toCharge);
  }
}
