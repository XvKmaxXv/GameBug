import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { seedSchema } from "@gamebug/shared";
import type { Prisma, SessionEvent, TestSession } from "@prisma/client";
import { BUG_CATALOG, BUG_PACKS, type BugPacks } from "../bugs/bugs.module";
import { BugCatalog } from "../bugs/catalog";
import { draw, newSeed } from "../bugs/engine";
import { MAX_OFFSET_SECONDS, now } from "../clock/clock";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { PROFILES } from "../users/profiles";
import { InvalidSeedError, UnknownProfileError } from "./errors";

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(BUG_PACKS) private readonly packs: BugPacks,
  ) {}

  /**
   * Cria a sessão de um login. Os bugs ativos dependem do perfil:
   * qa e incident → nenhum; fixed → o pacote; chaos → sorteio pela seed (informada ou gerada).
   * A seed só vale para o chaos; nos outros perfis é ignorada.
   */
  async create(username: string, seed?: string): Promise<TestSession> {
    // Object.hasOwn: "constructor", "__proto__" etc. não podem passar por perfil.
    if (!Object.hasOwn(PROFILES, username)) throw new UnknownProfileError(username);
    const profile = PROFILES[username]!;

    let sessionSeed: string | null = null;
    let activeBugs: string[] = [];

    if (profile.kind === "chaos") {
      if (seed !== undefined) {
        const parsed = seedSchema.safeParse(seed);
        if (!parsed.success) throw new InvalidSeedError(parsed.error.issues[0]?.message ?? "Seed inválida.");
      }
      sessionSeed = seed ?? newSeed();
      activeBugs = draw(sessionSeed, this.catalog.drawableCodes(), this.env.CHAOS_BUG_COUNT);
    } else if (profile.kind === "fixed" && profile.pack) {
      activeBugs = [...this.packs[profile.pack]].sort();
    }

    if (!this.env.BUGS_ENABLED) activeBugs = [];

    return this.prisma.testSession.create({
      data: {
        username,
        seed: sessionSeed,
        activeBugs,
        nonce: randomBytes(8).toString("hex"),
        lastSeenAt: new Date(),
      },
    });
  }

  /** Grava um evento da sessão, com a hora do relógio da sessão. */
  recordEvent(
    session: TestSession,
    kind: string,
    area?: string,
    data: Record<string, unknown> = {},
  ): Promise<SessionEvent> {
    return this.prisma.sessionEvent.create({
      data: {
        sessionId: session.id,
        at: now(session),
        kind,
        area: area ?? null,
        data: data as Prisma.InputJsonObject,
      },
    });
  }

  /** Marca o último acesso (hora real, não a do relógio de teste). */
  async touch(sessionId: string): Promise<void> {
    await this.prisma.testSession.update({ where: { id: sessionId }, data: { lastSeenAt: new Date() } });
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
