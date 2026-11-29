import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { ProblemException } from "../common/problem-details.filter";
import { SessionAuthService } from "./session-auth.service";
import { SESSAO_INVALIDA } from "./sessions.service";

/**
 * Rotas abertas (catálogo): sem token, a requisição segue como visitante anônimo (`request.session`
 * indefinido). Com token válido, a sessão vale. Com token presente mas vencido ou inválido → 401, para o
 * site renovar o token em vez de o usuário logado virar anônimo sem perceber.
 */
@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly auth: SessionAuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const session = await this.auth.authenticate(req);
    if (session === "invalid") throw new ProblemException(HttpStatus.UNAUTHORIZED, SESSAO_INVALIDA);
    if (session) req.session = session;
    return true;
  }
}
