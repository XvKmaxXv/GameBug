import { Injectable } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { AccessTokenService } from "../auth/access-tokens";
import { accessTokenFrom } from "../auth/cookies";
import { authNow } from "../clock/clock";
import { SessionsService } from "./sessions.service";

/**
 * Autentica a requisição pelo token (Bearer vence o cookie):
 * - sem token → null (visitante anônimo);
 * - token adulterado, vencido no relógio do login, de sessão inexistente, revogada, inativa ou na duração
 *   máxima → "invalid";
 * - válido → a sessão, já com a atividade marcada.
 */
@Injectable()
export class SessionAuthService {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly sessions: SessionsService,
  ) {}

  async authenticate(req: Request): Promise<TestSession | null | "invalid"> {
    const token = accessTokenFrom(req);
    if (!token) return null;
    const claims = await this.tokens.verify(token);
    if (!claims) return "invalid";
    const session = await this.sessions.findAlive(claims.sid);
    if (!session || session.username !== claims.sub) return "invalid";
    if (!(await this.sessions.checkDeadlines(session))) return "invalid";
    if (claims.exp * 1000 <= authNow(session).getTime()) return "invalid";
    return this.sessions.markActivity(session);
  }
}
