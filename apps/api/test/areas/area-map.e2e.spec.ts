import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { areaOf, NAO_MARCA } from "../../src/areas/area-map";
import { AREAS } from "../../src/areas/areas";
import { CATALOG } from "../../src/bugs/catalog";
import { ISENTOS, OPENAPI, underPrefix } from "../../src/common/request-path";
import { buildOpenApiDocument } from "../../src/configure-app";
import { createTestApp } from "../helpers/create-test-app";

const METODOS = ["get", "post", "put", "patch", "delete"] as const;

function foraDoProduto(path: string): boolean {
  return OPENAPI.includes(path) || ISENTOS.some((p) => underPrefix(path, p));
}

describe("mapa rota → área", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => app.close());

  it("toda rota do produto tem área ou está na lista das não marcadoras", () => {
    const paths = buildOpenApiDocument(app).paths;
    const rotas = Object.entries(paths).flatMap(([path, item]) =>
      METODOS.filter((m) => m in item).map(
        (m) => [m.toUpperCase(), path.replace(/\{[^}]+\}/g, "x")] as const,
      ),
    );
    expect(rotas.length).toBeGreaterThan(50);
    for (const [method, path] of rotas) {
      const area = areaOf(method, path);
      if (foraDoProduto(path)) expect(area, `${method} ${path}`).toBeNull();
      else expect(area, `rota do produto sem área: ${method} ${path}`).not.toBeNull();
    }
  });

  it("as áreas do mapa são as do catálogo de bugs", () => {
    expect(new Set(CATALOG.all().map((b) => b.area))).toEqual(new Set(AREAS));
  });

  it.each([
    ["GET", "/api/cart", NAO_MARCA],
    ["GET", "/api/auth/me", NAO_MARCA],
    ["GET", "/api/session/flags", NAO_MARCA],
    ["GET", "/api/notifications", NAO_MARCA],
    ["GET", "/api/notifications/stream", NAO_MARCA],
    ["POST", "/api/cart/items", "checkout"],
    ["DELETE", "/api/cart/items/x", "checkout"],
    ["GET", "/api/games/x/reviews", "catalogo"],
    ["POST", "/api/games/x/reviews", "catalogo"],
    ["POST", "/api/library/x/play", "checkout"],
    ["GET", "/api/orders/x", "checkout"],
    ["POST", "/api/auth/login", "autenticacao"],
    ["POST", "/api/auth/password/reset", "autenticacao"],
    ["GET", "/api/inbox/x", "autenticacao"],
    ["POST", "/api/notifications/x/read", "notificacoes"],
    ["GET", "/api/plans", "subscription"],
    ["PUT", "/api/subscription/card", "subscription"],
    ["POST", "/api/rentals/x/renew", "rental"],
    ["DELETE", "/api/profile/avatar", "profile"],
    ["PUT", "/api/wishlist/order", "profile"],
    ["GET", "/api/home", "catalogo"],
    ["GET", "/api/admin/sessions", null],
    ["GET", "/api/test/clock", null],
    ["GET", "/api/health", null],
    ["GET", "/api/openapi.json", null],
    ["GET", "/api/rota-que-nao-existe", null],
    ["GET", "/api/gamesx", null],
  ] as const)("%s %s → %s", (method, path, esperado) => {
    expect(areaOf(method, path)).toBe(esperado);
  });
});
