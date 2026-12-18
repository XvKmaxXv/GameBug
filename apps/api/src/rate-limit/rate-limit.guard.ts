import { type ExecutionContext, Injectable } from "@nestjs/common";
import { ThrottlerGuard, type ThrottlerLimitDetail } from "@nestjs/throttler";
import { msgLimiteRequisicoes } from "@gamebug/shared";
import type { Request, Response } from "express";
import { clientIp } from "../common/client-ip";
import { ProblemException } from "../common/problem-details.filter";

/**
 * Limite de requisições por IP (`clientIp`: o `req.ip`, já resolvido pelo `trust proxy`). O contador é um só por IP e por
 * limite, qualquer que seja a rota. Quem passa do limite recebe 429 em Problem Details, com `Retry-After`.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(clientIp(req as unknown as Request));
  }

  protected override generateKey(_context: ExecutionContext, tracker: string, throttlerName: string): string {
    return `${throttlerName}:${tracker}`;
  }

  protected override throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const segundos = Math.max(1, Math.ceil(detail.timeToBlockExpire));
    context.switchToHttp().getResponse<Response>().setHeader("Retry-After", String(segundos));
    throw new ProblemException(429, msgLimiteRequisicoes(segundos));
  }
}
