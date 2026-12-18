import { Injectable } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import { now } from "../clock/clock";
import { PrismaService } from "../prisma/prisma.service";
import type { Area } from "./areas";

/** Teto do memo: passou disso, esvazia. É só um atalho; a unicidade vem do banco. */
export const MAX_GRAVADAS = 10_000;

/** Grava a primeira vez que cada sessão exercita cada área (um evento `area` por sessão e área). */
@Injectable()
export class AreasService {
  /** `"<sessionId>:<area>"` já gravados: evita ir ao banco de novo. */
  private readonly gravadas = new Set<string>();

  constructor(private readonly prisma: PrismaService) {}

  async record(session: TestSession, area: Area): Promise<void> {
    const memo = `${session.id}:${area}`;
    if (this.gravadas.has(memo)) return;
    // A chave única (sessão, chave) faz das requisições simultâneas um evento só. Uma leitura só da hora
    // real: as duas horas do evento ficam exatamente a um deslocamento uma da outra.
    const real = new Date();
    await this.prisma.sessionEvent.createMany({
      data: [
        {
          sessionId: session.id,
          kind: "area",
          area,
          chave: `area:${area}`,
          at: now(session, real),
          realAt: real,
        },
      ],
      skipDuplicates: true,
    });
    if (this.gravadas.size >= MAX_GRAVADAS) this.gravadas.clear();
    this.gravadas.add(memo);
  }
}
