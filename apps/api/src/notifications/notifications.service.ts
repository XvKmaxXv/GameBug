import { HttpStatus, Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import {
  type AppNotification,
  MSG_NOTIFICACAO_NAO_ENCONTRADA,
  type NotificationList,
  type NotificationType,
  PLAN_NAME,
  PLAN_PRICE,
  type Plan,
  brasiliaMidnight,
} from "@gamebug/shared";
import type { Prisma, SessionNotification, TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { promoEndsAt } from "../catalog/promo";
import { now } from "../clock/clock";
import { CommerceState } from "../commerce/initial-state";
import { ProblemException } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { InboxService, type OutgoingEmail } from "../inbox/inbox.service";
import { IncidentsService } from "../incidents/incidents.service";
import { PrismaService } from "../prisma/prisma.service";
import { ProfileState } from "../profile/profile-state";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { SubscriptionService } from "../subscription/subscription.service";
import { promoEndingEmail, rentalExpiringEmail, trialEndingEmail, type NoticeEmailContext } from "./emails";
import { dueNotices, type NoticeDraft, type NoticeInput } from "./notices";

/** Quantas notificações a lista devolve. */
export const NOTIFICATIONS_LIST_MAX = 50;
const ORIGEM_PADRAO = "http://localhost:8180";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StoredNotification = AppNotification & { seq: number };
/** Chamado a cada notificação criada (a Task 6 liga o canal em tempo real aqui). */
export type NotificationCreatedListener = (sessionId: string, notification: StoredNotification) => void;

export function toNotification(row: SessionNotification): StoredNotification {
  return {
    id: row.id,
    tipo: row.tipo as NotificationType,
    titulo: row.titulo,
    mensagem: row.mensagem,
    link: row.link,
    criada_em: row.criadaEm.toISOString(),
    lida: row.lidaEm !== null,
    seq: row.seq,
  };
}

const semSeq = ({ seq: _seq, ...n }: StoredNotification): AppNotification => n;

/**
 * Notificações da sessão. Os avisos por data e os de estado (pedido pago, cobrança) são calculados do estado
 * do banco a cada leitura e gravados uma vez só (a `chave` é única por sessão); o relógio do produto da
 * sessão decide o que já chegou.
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly listeners: NotificationCreatedListener[] = [];

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
    private readonly sandbox: SandboxRegistry,
    private readonly profile: ProfileState,
    private readonly commerce: CommerceState,
    private readonly subscription: SubscriptionService,
    private readonly incidents: IncidentsService,
    private readonly inbox: InboxService,
  ) {}

  /** Reset da caixa de areia: apaga as notificações; os avisos são calculados de novo a partir do estado inicial. */
  onModuleInit(): void {
    this.sandbox.register("notificacoes", async (session) => {
      await this.prisma.$transaction([
        this.prisma.sessionNotification.deleteMany({ where: { sessionId: session.id } }),
        this.prisma.testSession.update({ where: { id: session.id }, data: { notificationSeq: 0 } }),
      ]);
    });
  }

  onCreated(cb: NotificationCreatedListener): void {
    this.listeners.push(cb);
  }

  /** Calcula e grava o que falta. Devolve as notificações criadas agora. Nada com o site fora do ar ou em manutenção. */
  async sync(session: TestSession, origin: string = ORIGEM_PADRAO): Promise<StoredNotification[]> {
    const real = this.realNow();
    const atual = await this.incidents.current(session.id, real);
    if (
      atual &&
      (atual.tipo === "fora_do_ar" || atual.tipo === "manutencao") &&
      this.incidents.status(atual, real) === "em_andamento"
    ) {
      return [];
    }

    await this.commerce.ensureInitialized(session);
    const sub = await this.subscription.catchUp(session);
    const fresh = await this.prisma.testSession.findUniqueOrThrow({ where: { id: session.id } });
    const agora = now(fresh);
    const prefs = await this.profile.values(fresh);
    const sid = session.id;

    const rentals = await this.prisma.rental.findMany({ where: { sessionId: sid }, include: { game: true } });
    const cobrancas = await this.prisma.subscriptionCharge.findMany({
      where: { sessionId: sid },
      orderBy: { numero: "asc" },
    });
    const pedidos = await this.prisma.order.findMany({
      where: { sessionId: sid, status: "pago" },
      orderBy: { createdAt: "asc" },
    });
    const lista = await this.prisma.wishlistItem.findMany({
      where: { sessionId: sid },
      include: { game: true },
    });
    const manutencoes = await this.prisma.sessionIncident.findMany({
      where: { sessionId: sid, tipo: "manutencao" },
    });

    const input: NoticeInput = {
      avisos: prefs.avisos,
      // Ativo: nem encerrado nem agendado, e que vence depois da criação do estado inicial da compra
      // (`commerceInitAt`, hora do relógio do produto). O aluguel inicial que já tinha vencido não vira aviso.
      rentals: rentals.map((r) => ({
        id: r.id,
        jogo: r.game.nome,
        venceEm: r.venceEm,
        ativo:
          r.encerradoEm === null &&
          r.comecaEm <= agora &&
          fresh.commerceInitAt !== null &&
          r.venceEm >= fresh.commerceInitAt,
      })),
      trial:
        sub?.status === "teste"
          ? {
              id: sub.id,
              plano: sub.plano,
              fimTeste: brasiliaMidnight(sub.proximaCobranca),
              primeiraCobranca: sub.proximaCobranca,
              valor: PLAN_PRICE[sub.plano as Plan] / 100,
            }
          : null,
      charges: cobrancas.map((c) => ({
        id: c.id,
        tipo: c.tipo,
        plano: c.plano,
        valor: c.valorCentavos / 100,
        status: c.status,
      })),
      // Os pedidos do estado inicial (GB-0001 a GB-0003) têm data retroativa, anterior à criação do estado (`commerceInitAt`, relógio do produto).
      paidOrders: pedidos
        .filter((o) => fresh.commerceInitAt !== null && o.createdAt >= fresh.commerceInitAt)
        .map((o) => ({ id: o.id, numero: o.numero })),
      promos: lista
        .filter((i) => i.game.promoPrecoCentavos !== null && i.game.promoDias !== null)
        .map((i) => ({
          gameId: i.gameId,
          slug: i.game.slug,
          jogo: i.game.nome,
          preco: i.game.promoPrecoCentavos! / 100,
          fim: promoEndsAt(fresh.startedAt, i.game.promoDias!),
        })),
    };

    // ⚠️ Bugs propositais (NTF_AVISO_ATRASADO e NTF_IGNORA_PREFERENCIA): ver `dueNotices`.
    const drafts = dueNotices(input, agora, {
      atrasado: isActive(fresh, "NTF_AVISO_ATRASADO", this.env),
      ignoraPreferencia: isActive(fresh, "NTF_IGNORA_PREFERENCIA", this.env),
    });
    for (const m of manutencoes) {
      const status = this.incidents.status(m, real);
      if (status === "avisado") {
        const n = Math.ceil((m.inicio.getTime() - real.getTime()) / 1000);
        drafts.push({
          chave: `manutencao:${m.id}:aviso`,
          tipo: "manutencao_programada",
          titulo: "Manutenção programada",
          mensagem: `O site entra em manutenção em ${n} segundos.`,
          link: null,
        });
      } else if (status === "encerrado" && (m.encerradoEm === null || m.encerradoEm >= m.inicio)) {
        drafts.push({
          chave: `manutencao:${m.id}:fim`,
          tipo: "manutencao_concluida",
          titulo: "Manutenção concluída",
          mensagem: "Tudo funcionando de novo.",
          link: null,
        });
      }
    }

    const gravadas = await this.gravar(sid, drafts, agora);
    const criadas = gravadas.map((g) => g.notificacao);
    if (criadas.length === 0) return criadas;

    await this.enviarEmails(fresh, prefs, gravadas, { origin, agora }, input, lista);
    for (const n of criadas) for (const cb of this.listeners) cb(sid, n);
    return criadas;
  }

  /** Grava os rascunhos cuja chave ainda não existe, em ordem, com a sequência da sessão (linha travada). */
  private async gravar(
    sessionId: string,
    drafts: NoticeDraft[],
    agora: Date,
  ): Promise<{ chave: string; notificacao: StoredNotification }[]> {
    if (drafts.length === 0) return [];
    // Leitura simples antes de travar: nas leituras repetidas (canal a cada 5 s) quase nunca há nada novo.
    const jaExistem = new Set(
      (
        await this.prisma.sessionNotification.findMany({
          where: { sessionId, chave: { in: drafts.map((d) => d.chave) } },
          select: { chave: true },
        })
      ).map((e) => e.chave),
    );
    const novos = drafts.filter((d) => !jaExistem.has(d.chave));
    if (novos.length === 0) return [];
    return this.prisma.$transaction(async (tx) => {
      const [linha] = await tx.$queryRaw<{ notification_seq: number }[]>`
        SELECT notification_seq FROM test_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
      if (!linha) return [];
      const existentes = new Set(
        (
          await tx.sessionNotification.findMany({
            where: { sessionId, chave: { in: novos.map((d) => d.chave) } },
            select: { chave: true },
          })
        ).map((e) => e.chave),
      );
      let seq = linha.notification_seq;
      const criadas: { chave: string; notificacao: StoredNotification }[] = [];
      for (const d of novos) {
        if (existentes.has(d.chave)) continue;
        existentes.add(d.chave);
        seq += 1;
        const row = await tx.sessionNotification.create({
          data: { sessionId, seq, ...d, criadaEm: agora },
        });
        criadas.push({ chave: d.chave, notificacao: toNotification(row) });
      }
      if (criadas.length > 0) {
        await tx.testSession.update({ where: { id: sessionId }, data: { notificationSeq: seq } });
      }
      return criadas;
    });
  }

  /**
   * E-mails das notificações novas, só para contas do cadastro. Uma falha da caixa vai para fora sem derrubar
   * a notificação, que já está gravada.
   */
  private async enviarEmails(
    session: TestSession,
    prefs: { avisos: boolean; ofertasEmail: boolean },
    criadas: readonly { chave: string; notificacao: StoredNotification }[],
    ctx: { origin: string; agora: Date },
    input: NoticeInput,
    lista: { gameId: number; game: { precoCentavos: number } }[],
  ): Promise<void> {
    if (session.accountId === null) return;
    const conta = await this.prisma.account.findUnique({ where: { id: session.accountId } });
    if (!conta) return;
    const base: NoticeEmailContext = { to: conta.email, origin: ctx.origin, sentAt: ctx.agora };
    const emails: OutgoingEmail[] = [];
    for (const { chave, notificacao: n } of criadas) {
      if (n.tipo === "aluguel_vencendo" && prefs.avisos) {
        const r = input.rentals.find((x) => chave === `aluguel_vencendo:${x.id}:${x.venceEm.toISOString()}`);
        if (r) emails.push(rentalExpiringEmail(base, r.jogo, r.venceEm));
      } else if (n.tipo === "teste_terminando" && prefs.avisos && input.trial) {
        const t = input.trial;
        emails.push(trialEndingEmail(base, PLAN_NAME[t.plano as Plan], t.primeiraCobranca, t.valor));
      } else if (n.tipo === "promocao_terminando" && prefs.ofertasEmail) {
        const p = input.promos.find((x) => chave === `promo:${x.gameId}:${x.fim.toISOString()}`);
        const original = lista.find((x) => x.gameId === p?.gameId)?.game.precoCentavos;
        if (p && original !== undefined) {
          emails.push(promoEndingEmail(base, { ...p, precoOriginal: original / 100 }));
        }
      }
    }
    for (const email of emails) {
      try {
        await this.inbox.send(email);
      } catch (e) {
        // A notificação já está gravada; a falha da caixa de e-mail não a desfaz.
        this.logger.warn(
          `E-mail "${email.subject}" não enviado: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }

  async list(session: TestSession, origin?: string): Promise<NotificationList> {
    await this.sync(session, origin);
    const where: Prisma.SessionNotificationWhereInput = { sessionId: session.id };
    const [rows, naoLidas] = await Promise.all([
      this.prisma.sessionNotification.findMany({
        where,
        orderBy: [{ criadaEm: "desc" }, { seq: "desc" }],
        take: NOTIFICATIONS_LIST_MAX,
      }),
      this.prisma.sessionNotification.count({ where: { ...where, lidaEm: null } }),
    ]);
    return { itens: rows.map((r) => semSeq(toNotification(r))), nao_lidas: naoLidas };
  }

  /** Marca uma como lida. 404 se o id não é UUID, não existe ou é de outra sessão. */
  async markRead(session: TestSession, id: string): Promise<void> {
    const row = UUID.test(id)
      ? await this.prisma.sessionNotification.findFirst({ where: { id, sessionId: session.id } })
      : null;
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, MSG_NOTIFICACAO_NAO_ENCONTRADA);
    // ⚠️ Bug proposital (NTF_LIDA_NAO_PERSISTE): responde 204, mas não grava; ao recarregar volta a não lida.
    if (isActive(session, "NTF_LIDA_NAO_PERSISTE", this.env)) return;
    if (row.lidaEm === null) {
      await this.prisma.sessionNotification.update({ where: { id }, data: { lidaEm: now(session) } });
    }
  }

  async markAllRead(session: TestSession): Promise<void> {
    await this.prisma.sessionNotification.updateMany({
      where: { sessionId: session.id, lidaEm: null },
      data: { lidaEm: now(session) },
    });
  }

  /** As notificações com sequência maior que `seq`, em ordem (reconexão do canal). */
  async since(session: TestSession, seq: number): Promise<StoredNotification[]> {
    const rows = await this.prisma.sessionNotification.findMany({
      where: { sessionId: session.id, seq: { gt: seq } },
      orderBy: { seq: "asc" },
    });
    return rows.map(toNotification);
  }
}
