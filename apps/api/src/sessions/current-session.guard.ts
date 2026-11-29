import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { ProblemException } from "../common/problem-details.filter";
import { SessionAuthService } from "./session-auth.service";
import { SESSAO_INVALIDA } from "./sessions.service";

/**
 * Exige uma sessão de teste válida e a coloca em `request.session`.
 * Ordem (no SessionAuthService): token (Bearer vence o cookie) → assinatura → sessão no banco → revogada? →
 * duração máxima e inatividade (que revogam) → validade do token no relógio do login → marca a atividade.
 */
@Injectable()
export class CurrentSessionGuard implements CanActivate {
  constructor(private readonly auth: SessionAuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const session = await this.auth.authenticate(req);
    if (!session || session === "invalid")
      throw new ProblemException(HttpStatus.UNAUTHORIZED, SESSAO_INVALIDA);
    req.session = session;
    return true;
  }
}
