import { Injectable, Logger, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { requestPath } from "../common/request-path";
import { IncidentsService } from "../incidents/incidents.service";
import { SessionIdentifier } from "../sessions/session-identifier";
import { areaOf, NAO_MARCA } from "./area-map";
import { AreasService } from "./areas.service";

/**
 * Registra as áreas que a sessão exercita, antes do IncidentMiddleware. Grava na entrada, então a
 * requisição conta com qualquer status da resposta (401, 422, 503...). Enquanto há um incidente ativo
 * na sessão, toda requisição do produto (inclusive as não marcadoras) conta também para `incidentes`.
 */
@Injectable()
export class AreaMiddleware implements NestMiddleware {
  private readonly logger = new Logger("Areas");

  constructor(
    private readonly areas: AreasService,
    private readonly identifier: SessionIdentifier,
    private readonly incidents: IncidentsService,
  ) {}

  /** O registro é só para o admin: uma falha dele é registrada no log e nunca derruba a requisição. */
  async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
      await this.record(req);
    } catch (e) {
      this.logger.error(
        `Falha ao registrar a área de ${req.method} ${requestPath(req)}`,
        e instanceof Error ? e.stack : String(e),
      );
    }
    next();
  }

  private async record(req: Request): Promise<void> {
    const area = areaOf(req.method, requestPath(req));
    if (area === null) return;
    const session = await this.identifier.identify(req);
    if (!session) return;
    if (area !== NAO_MARCA) await this.areas.record(session, area);
    if (await this.incidents.current(session.id)) await this.areas.record(session, "incidentes");
  }
}
