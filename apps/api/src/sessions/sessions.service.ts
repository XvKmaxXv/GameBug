import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { seedSchema } from "@gamebug/shared";
import type { Account, Prisma, SessionEvent, TestSession } from "@prisma/client";
import { BUG_CATALOG, BUG_PACKS, type BugPacks } from "../bugs/bugs.module";
import { BugCatalog } from "../bugs/catalog";
import { isActive } from "../bugs/active";
import { draw, newSeed } from "../bugs/engine";
import { authNow, MAX_OFFSET_SECONDS, now } from "../clock/clock";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { surpriseSchedule } from "../incidents/schedule";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { PROFILES } from "../users/profiles";
import { InvalidSeedError, UnknownProfileError } from "./errors";

/** Detalhe de todo 401 de sessão (guard e renovação). */
export const SESSAO_INVALIDA = "Sessão expirada ou inválida.";

export type RevokeReason =
  "logout" | "inatividade" | "duracao_maxima" | "reuso_renovacao" | "senha_alterada" | "usuario_removido";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * O login exercita a `autenticacao` (toda suíte loga: aproximação aceita). Gravado junto com a sessão, que
 * nasce com o relógio sem deslocamento: `at` e `real_at` são a hora real.
 */
function loginAreaEvent(): Prisma.SessionEventCreateWithoutSessionInput {
  const agora = new Date();
  return { kind: "area", area: "autenticacao", chave: "area:autenticacao", at: agora, realAt: agora };
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(BUG_PACKS) private readonly packs: BugPacks,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  /**
   * Cria a sessão de um login. Os bugs ativos dependem do perfil:
   * qa → nenhum; fixed → o pacote; chaos → sorteio pela seed (informada ou gerada); incident → nenhum.
   * A seed só vale para o chaos e o incident (nos outros perfis é ignorada); nesses dois ela também
   * sorteia a agenda de incidentes de surpresa, gravada junto com a sessão.
   */
  async create(username: string, seed?: string): Promise<TestSession> {
    // Object.hasOwn: "constructor", "__proto__" etc. não podem passar por perfil.
    if (!Object.hasOwn(PROFILES, username)) throw new UnknownProfileError(username);
    const profile = PROFILES[username]!;

    let sessionSeed: string | null = null;
    let activeBugs: string[] = [];

    if (profile.kind === "chaos" || profile.kind === "incident") {
      if (seed !== undefined) {
        const parsed = seedSchema.safeParse(seed);
        if (!parsed.success) throw new InvalidSeedError(parsed.error.issues[0]?.message ?? "Seed inválida.");
      }
      sessionSeed = seed ?? newSeed();
      if (profile.kind === "chaos") {
        activeBugs = draw(sessionSeed, this.catalog.drawableCodes(), this.env.CHAOS_BUG_COUNT);
      }
    } else if (profile.kind === "fixed" && profile.pack) {
      activeBugs = [...this.packs[profile.pack]].sort();
    }

    if (!this.env.BUGS_ENABLED) activeBugs = [];

    const agenda =
      sessionSeed !== null && (profile.kind === "chaos" || profile.kind === "incident")
        ? surpriseSchedule(sessionSeed, profile.kind === "chaos" ? "chaos" : "unstable", this.realNow())
        : [];

    return this.prisma.testSession.create({
      data: {
        username,
        seed: sessionSeed,
        activeBugs,
        nonce: randomBytes(8).toString("hex"),
        lastSeenAt: new Date(),
        events: { create: loginAreaEvent() },
        ...(agenda.length > 0
          ? { incidents: { createMany: { data: agenda.map((a) => ({ ...a, origem: "surpresa" })) } } }
          : {}),
      },
    });
  }

  /**
   * Sessão de uma conta do cadastro. Contas sem bugs ficam sem bugs; contas do domínio de bugs
   * (gabarito da conta não vazio) recebem também o pacote auth nas sessões.
   */
  createForAccount(account: Account): Promise<TestSession> {
    const activeBugs =
      this.env.BUGS_ENABLED && account.activeBugs.length > 0 ? [...this.packs.auth].sort() : [];
    return this.prisma.testSession.create({
      data: {
        username: account.email,
        accountId: account.id,
        seed: null,
        activeBugs,
        nonce: randomBytes(8).toString("hex"),
        lastSeenAt: new Date(),
        events: { create: loginAreaEvent() },
      },
    });
  }

  /**
   * Sessão de um usuário de teste próprio (criado no admin): os bugs atuais do pacote dele, sem seed (a seed
   * informada no login é ignorada, como nos usuários de pacote fixo) e sem incidentes de surpresa.
   */
  createForCustomUser(username: string, bugs: readonly string[]): Promise<TestSession> {
    const activeBugs = this.env.BUGS_ENABLED ? [...bugs].sort() : [];
    return this.prisma.testSession.create({
      data: {
        username,
        seed: null,
        activeBugs,
        nonce: randomBytes(8).toString("hex"),
        lastSeenAt: new Date(),
        events: { create: loginAreaEvent() },
      },
    });
  }

  /** Sessão ainda não revogada, ou null (id inexistente, que não é UUID, ou revogada). */
  async findAlive(sessionId: string): Promise<TestSession | null> {
    if (!UUID.test(sessionId)) return null;
    const session = await this.prisma.testSession.findUnique({ where: { id: sessionId } });
    return session && !session.revokedAt ? session : null;
  }

  /**
   * Aplica a duração máxima e a inatividade no relógio do login. Se alguma passou, revoga a sessão
   * (gravando o motivo) e devolve false. Vale para o guard e para a renovação.
   */
  async checkDeadlines(session: TestSession): Promise<boolean> {
    const agora = authNow(session).getTime();
    if (agora - session.startedAt.getTime() > this.env.SESSION_MAX_HOURS * 3600_000) {
      await this.revoke(session.id, "duracao_maxima");
      return false;
    }
    const inativo = agora - session.lastActivityAt.getTime() > this.env.SESSION_IDLE_MINUTES * 60_000;
    // ⚠️ Bug proposital (AUTH_INATIVIDADE_IGNORADA): a inatividade não é aplicada.
    if (inativo && !isActive(session, "AUTH_INATIVIDADE_IGNORADA", this.env)) {
      await this.revoke(session.id, "inatividade");
      return false;
    }
    return true;
  }

  /** Conta uma tentativa de renovação (atômico) e devolve o novo total com os bugs da sessão. */
  async countRefreshAttempt(sessionId: string): Promise<{ attempts: number; activeBugs: string[] } | null> {
    const rows = await this.prisma.$queryRaw<{ refresh_attempts: number; active_bugs: string[] }[]>`
      UPDATE test_sessions SET refresh_attempts = refresh_attempts + 1
      WHERE id = ${sessionId}::uuid
      RETURNING refresh_attempts, active_bugs`;
    const row = rows[0];
    return row ? { attempts: row.refresh_attempts, activeBugs: row.active_bugs } : null;
  }

  /** Marca a atividade: `lastActivityAt` no relógio do login e `lastSeenAt` na hora real. */
  async markActivity(session: TestSession): Promise<TestSession> {
    const lastActivityAt = authNow(session);
    const lastSeenAt = new Date();
    await this.prisma.testSession.updateMany({
      where: { id: session.id },
      data: { lastActivityAt, lastSeenAt },
    });
    return { ...session, lastActivityAt, lastSeenAt };
  }

  /** Revoga a sessão (idempotente: a primeira revogação e o seu motivo valem). */
  async revoke(sessionId: string, reason: RevokeReason): Promise<void> {
    await this.prisma.testSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    });
    await this.prisma.refreshToken.deleteMany({ where: { sessionId } });
  }

  /** Grava um evento da sessão, com a hora do relógio da sessão e a hora real. */
  recordEvent(
    session: TestSession,
    kind: string,
    area?: string,
    data: Record<string, unknown> = {},
  ): Promise<SessionEvent> {
    // Uma leitura só da hora real: as duas horas do evento ficam exatamente a um deslocamento uma da outra.
    const real = this.realNow();
    return this.prisma.sessionEvent.create({
      data: {
        sessionId: session.id,
        at: now(session, real),
        realAt: real,
        kind,
        area: area ?? null,
        data: data as Prisma.InputJsonObject,
      },
    });
  }

  /** Marca o último acesso (hora real, não a do relógio de teste). */
  async touch(sessionId: string): Promise<void> {
    await this.prisma.testSession.updateMany({ where: { id: sessionId }, data: { lastSeenAt: new Date() } });
  }

  /**
   * Soma `seconds` ao relógio numa única instrução UPDATE, só se o total não passar do limite.
   * Atômico: avanços concorrentes na mesma sessão se acumulam todos. Devolve null se estouraria o limite.
   */
  async advanceClock(sessionId: string, seconds: number, affectsLogin = false): Promise<TestSession | null> {
    const limit = MAX_OFFSET_SECONDS - seconds;
    const { count } = await this.prisma.testSession.updateMany({
      where: {
        id: sessionId,
        clockOffsetSeconds: { lte: limit },
        ...(affectsLogin ? { authClockOffsetSeconds: { lte: limit } } : {}),
      },
      data: {
        clockOffsetSeconds: { increment: seconds },
        ...(affectsLogin ? { authClockOffsetSeconds: { increment: seconds } } : {}),
      },
    });
    return count === 0 ? null : this.prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
  }

  setClockOffset(sessionId: string, seconds: number): Promise<TestSession> {
    return this.prisma.testSession.update({
      where: { id: sessionId },
      data: { clockOffsetSeconds: seconds },
    });
  }
}
