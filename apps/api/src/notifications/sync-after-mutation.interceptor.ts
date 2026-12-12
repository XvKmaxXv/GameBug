import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Request, Response } from "express";
import type { Observable } from "rxjs";
import { publicOrigin } from "../common/public-origin";
import { NotificationsService } from "./notifications.service";

const MUTAVEIS = ["POST", "PUT", "PATCH", "DELETE"];

/**
 * Depois de uma ação com sessão que altera dados e responde 2xx, calcula as notificações em segundo plano,
 * para o canal em tempo real recebê-las na hora (ex.: o pedido pago, o relógio avançado).
 */
@Injectable()
export class SyncAfterMutationInterceptor implements NestInterceptor {
  constructor(private readonly notifications: NotificationsService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() === "http") {
      const req = ctx.switchToHttp().getRequest<Request>();
      const res = ctx.switchToHttp().getResponse<Response>();
      const session = req.session;
      if (session && MUTAVEIS.includes(req.method)) {
        const origin = publicOrigin(req);
        res.once("finish", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            this.notifications.syncInBackground(session.id, origin);
          }
        });
      }
    }
    return next.handle();
  }
}
