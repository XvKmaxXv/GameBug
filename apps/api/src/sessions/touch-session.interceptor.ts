import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import type { Observable } from "rxjs";
import { SessionsService } from "./sessions.service";

/** Em toda requisição com sessão, atualiza o último acesso (`lastSeenAt`). */
@Injectable()
export class TouchSessionInterceptor implements NestInterceptor {
  constructor(private readonly sessions: SessionsService) {}

  async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const session = ctx.switchToHttp().getRequest<Request>().session;
    if (session) await this.sessions.touch(session.id);
    return next.handle();
  }
}
