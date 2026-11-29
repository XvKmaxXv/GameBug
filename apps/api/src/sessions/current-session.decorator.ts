import { createParamDecorator, type ExecutionContext, HttpStatus } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { ProblemException } from "../common/problem-details.filter";
import { SESSAO_INVALIDA } from "./sessions.service";

/** Injeta a sessão de teste colocada pelo CurrentSessionGuard. */
export const CurrentSession = createParamDecorator((_data: unknown, ctx: ExecutionContext): TestSession => {
  const session = ctx.switchToHttp().getRequest<Request>().session;
  if (!session) throw new ProblemException(HttpStatus.UNAUTHORIZED, SESSAO_INVALIDA);
  return session;
});
