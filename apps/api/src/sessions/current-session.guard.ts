import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AccessTokenService } from "../auth/access-tokens";
import { accessTokenFrom } from "../auth/cookies";
import { authNow } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { SessionsService, SESSAO_INVALIDA } from "./sessions.service";

/**
 * Exige uma sessão de teste válida e a coloca em `request.session`.
 * Ordem: token (Bearer vence o cookie) → assinatura → sessão no banco → revogada? →
 * duração máxima e inatividade (que revogam) → validade do token no relógio do login → marca a atividade.
 */
@Injectable()
export class CurrentSessionGuard implements CanActivate {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const recusa = () => new ProblemException(HttpStatus.UNAUTHORIZED, SESSAO_INVALIDA);

    const token = accessTokenFrom(req);
    if (!token) throw recusa();
    const claims = await this.tokens.verify(token);
    if (!claims) throw recusa();
    const session = await this.sessions.findAlive(claims.sid);
    if (!session || session.username !== claims.sub) throw recusa();
    if (!(await this.sessions.checkDeadlines(session))) throw recusa();
    if (claims.exp * 1000 <= authNow(session).getTime()) throw recusa();

    req.session = await this.sessions.markActivity(session);
    return true;
  }
}
