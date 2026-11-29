import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/** Janela, em hora real, em que um token recém-trocado ainda vale (duas abas renovando juntas). */
export const REUSE_GRACE_MS = 10_000;

export type RotateResult =
  | { readonly kind: "ok"; readonly sessionId: string; readonly newRaw: string }
  | { readonly kind: "reuse"; readonly sessionId: string }
  | { readonly kind: "invalid" };

const hash = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** Tokens de renovação: aleatórios, guardados só como sha256, trocados a cada uso. */
@Injectable()
export class RefreshTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(sessionId: string): Promise<string> {
    const raw = randomBytes(32).toString("base64url");
    await this.prisma.refreshToken.create({ data: { sessionId, tokenHash: hash(raw) } });
    return raw;
  }

  async rotate(raw: string, realNow: Date = new Date()): Promise<RotateResult> {
    if (!raw) return { kind: "invalid" };
    const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash(raw) } });
    if (!token) return { kind: "invalid" };

    // Marca como usado de forma atômica: entre duas renovações simultâneas, só uma "ganha" a troca.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: realNow },
    });
    let usedAt = realNow;
    if (count === 0) {
      const atual = await this.prisma.refreshToken.findUnique({ where: { id: token.id } });
      if (!atual?.usedAt) return { kind: "invalid" };
      usedAt = atual.usedAt;
      if (realNow.getTime() - usedAt.getTime() > REUSE_GRACE_MS) {
        return { kind: "reuse", sessionId: token.sessionId };
      }
    }

    const newRaw = await this.issue(token.sessionId);
    const novo = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash(newRaw) } });
    if (count === 1 && novo) {
      await this.prisma.refreshToken.update({ where: { id: token.id }, data: { replacedById: novo.id } });
    }
    return { kind: "ok", sessionId: token.sessionId, newRaw };
  }

  /** Sessão dona de um token de renovação (usado ou não), sem trocá-lo. */
  async sessionIdOf(raw: string): Promise<string | null> {
    const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash(raw) } });
    return token?.sessionId ?? null;
  }

  async revokeAll(sessionId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { sessionId } });
  }
}
