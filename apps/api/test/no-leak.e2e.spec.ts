import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../src/prisma/prisma.service";
import { CurrentSessionGuard } from "../src/sessions/current-session.guard";
import { createTestApp } from "./helpers/create-test-app";
import { truncateAll } from "./helpers/db";
import { fakeSessionGuard } from "./helpers/session-auth";

const SEGREDO = "BUG_SECRETO_X";
const PROIBIDOS = [SEGREDO, "activeBugs", "active_bugs"];

function semVazamento(rotulo: string, r: request.Response) {
  const partes = [r.text ?? "", JSON.stringify(r.headers), JSON.stringify(r.headers["set-cookie"] ?? [])];
  for (const proibido of PROIBIDOS) {
    for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
  }
}

describe("nenhuma rota pública vaza código de bug", () => {
  let app: INestApplication;
  const auth = fakeSessionGuard(() => app);

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideGuard(CurrentSessionGuard).useValue(auth.guard),
    });
    const prisma = app.get(PrismaService);
    await truncateAll(prisma);
    auth.use(
      await prisma.testSession.create({
        data: {
          username: "chaos_user",
          seed: "abc123",
          activeBugs: [SEGREDO],
          nonce: "fedcba9876543210",
          lastSeenAt: new Date(),
        },
      }),
    );
  });
  afterAll(async () => app.close());

  it("nenhuma rota pública vaza código de bug", async () => {
    const server = app.getHttpServer();
    const schema = (await request(server).get("/api/openapi.json")).body as {
      paths: Record<string, Record<string, unknown>>;
    };

    // Parâmetros de rota ganham valores de exemplo (um UUID qualquer basta: a resposta 404 também é conferida).
    const VALORES: Record<string, string> = { "{id}": "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b" };
    const rotasGet = Object.entries(schema.paths)
      .filter(([path, ops]) => "get" in ops && !path.startsWith("/api/admin"))
      .map(([path]) => path.replace(/\{[^}]+\}/g, (p) => VALORES[p] ?? p));
    expect(rotasGet.length).toBeGreaterThan(0);
    expect(
      rotasGet.some((p) => p.includes("{")),
      "rotas com parâmetro precisam de valores no teste",
    ).toBe(false);

    for (const path of [...rotasGet, "/api/docs", "/api/redoc", "/api/openapi.json"]) {
      semVazamento(`GET ${path}`, await request(server).get(path));
    }

    const rotasDeTeste: [string, object][] = [
      ["/api/test/clock/advance", { dias: 1 }],
      ["/api/test/clock/advance", { dias: -1 }],
      ["/api/test/clock/reset", {}],
      ["/api/test/reset", {}],
    ];
    for (const [path, body] of rotasDeTeste) {
      semVazamento(`POST ${path}`, await request(server).post(path).send(body));
    }
  });
});
