import { Injectable } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { AccessTokenService } from "../auth/access-tokens";
import { accessTokenFrom, refreshTokenFrom } from "../auth/cookies";
import { RefreshTokenService } from "../auth/refresh-tokens";
import { requestPath } from "../common/request-path";
import { SessionsService } from "./sessions.service";

/**
 * Sessão de uma requisição para os middlewares (incidentes e áreas), só lendo, sem marcar atividade:
 * pelo token de acesso (assinatura válida, mesmo vencido) ou, na renovação, pelo cookie de renovação.
 * Só sessão não revogada. O resultado fica em `req.sessaoIdentificada`: a segunda chamada não vai ao banco.
 */
@Injectable()
export class SessionIdentifier {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly sessions: SessionsService,
  ) {}

  async identify(req: Request): Promise<TestSession | null> {
    if (req.sessaoIdentificada !== undefined) return req.sessaoIdentificada;
    const session = await this.find(req);
    req.sessaoIdentificada = session;
    return session;
  }

  private async find(req: Request): Promise<TestSession | null> {
    const token = accessTokenFrom(req);
    const claims = token ? await this.accessTokens.verify(token) : null;
    if (claims) {
      const session = await this.sessions.findAlive(claims.sid);
      if (session && session.username === claims.sub) return session;
    }
    if (requestPath(req) === "/api/auth/refresh") {
      const raw = refreshTokenFrom(req);
      const sessionId = raw ? await this.refreshTokens.sessionIdOf(raw) : null;
      if (sessionId) return this.sessions.findAlive(sessionId);
    }
    return null;
  }
}
