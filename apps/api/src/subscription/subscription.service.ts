// ⚠️ Os ramos SUB_TESTE_COBRA_CEDO, SUB_ANCORA_DERIVA, SUB_TESTE_REPETIDO, SUB_ASSINAR_LENTO e
// SUB_VALOR_EM_CENTAVOS são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { HttpStatus, Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import {
  type Charge,
  type CreateSubscription,
  PENDING_DAYS,
  type Plan,
  PLAN_NAME,
  PLAN_PRICE,
  type PlanInfo,
  PLANS,
  type Subscription,
  type SubscriptionResult,
  TRIAL_DAYS,
  addDays,
  brasiliaDay,
  brasiliaMidnight,
  isExpiryValid,
  nextChargeDay,
  parseExpiry,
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
import { CARTAO_VENCIDO, RECUSADO_EMISSOR, cardOutcome, isCardExpiredOn } from "../commerce/cards";
import { DADOS_INVALIDOS } from "../commerce/checkout.service";
import { ProblemException } from "../common/problem-details.filter";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { JA_TEM_ASSINATURA, SEM_ASSINATURA, TESTE_JA_USADO } from "./rules";

export type { SubscriptionRow };

/** Atraso do SUB_ASSINAR_LENTO, em ms. */
export const ATRASO_ASSINAR_MS = 6000;

const reais = (centavos: number) => centavos / 100;
const numeroCobranca = (seq: number) => `AS-${String(seq).padStart(4, "0")}`;
const diaDoMes = (dia: string) => Number(dia.slice(8, 10));

/** Jogos inclusos em cada plano (campo `planos` do catálogo fixo). */
const JOGOS_DO_PLANO: Record<Plan, number> = {
  basico: GAMES.filter((g) => g.planos.includes("basico")).length,
  premium: GAMES.filter((g) => g.planos.includes("premium")).length,
};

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
    if (!db) return this.prisma.$transaction((tx) => this.catchUp(session, tx));
    const [travada] = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM subscriptions
      WHERE session_id = ${session.id}::uuid AND status <> 'encerrada'
      FOR UPDATE`;
    if (!travada) return null;
    let row = await db.subscription.findUniqueOrThrow({ where: { id: travada.id } });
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
          data: { status: "encerrada", encerradaEm: addDays(row.pendenteDesde, PENDING_DAYS) },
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

  /** Os 2 planos. Com login, `hoje` e `teste_gratis_disponivel` (a sessão nunca assinou). */
  async plans(session?: TestSession): Promise<PlanInfo[]> {
    let extra: Pick<PlanInfo, "hoje" | "teste_gratis_disponivel"> = {};
    if (session) {
      await this.catchUp(session);
      const assinaturas = await this.prisma.subscription.count({ where: { sessionId: session.id } });
      extra = { teste_gratis_disponivel: assinaturas === 0, hoje: brasiliaDay(now(session)) };
    }
    return PLANS.map((id) => ({
      id,
      nome: PLAN_NAME[id],
      preco: reais(PLAN_PRICE[id]),
      jogos_inclusos: JOGOS_DO_PLANO[id],
      teste_gratis_dias: TRIAL_DAYS,
      ...extra,
    }));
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
    // O formato e o mês 01-12 o schema já garantiu.
    if (!isExpiryValid(parseExpiry(body.cartao.validade)!, agora)) {
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [
        { campo: "cartao.validade", mensagem: CARTAO_VENCIDO },
      ]);
    }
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
        cartaoFinal: body.cartao.numero.replace(/ /g, "").slice(-4),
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
}
