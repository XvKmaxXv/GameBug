import { Logger } from "@nestjs/common";
import type { Request } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AreaMiddleware } from "../../src/areas/area.middleware";
import type { AreasService } from "../../src/areas/areas.service";
import type { IncidentsService } from "../../src/incidents/incidents.service";
import type { SessionIdentifier } from "../../src/sessions/session-identifier";

afterEach(() => vi.restoreAllMocks());

describe("AreaMiddleware: falha ao registrar", () => {
  it("registra a mensagem e o stack (não o objeto cru) e segue a requisição", async () => {
    const erro = new Error("banco fora");
    const identifier = { identify: () => Promise.reject(erro) } as unknown as SessionIdentifier;
    const middleware = new AreaMiddleware({} as AreasService, identifier, {} as IncidentsService);
    const log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const next = vi.fn();

    await middleware.use(
      { method: "GET", originalUrl: "/api/games", url: "/api/games" } as Request,
      {} as never,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("Falha ao registrar a área de GET /api/games", erro.stack);
  });
});
