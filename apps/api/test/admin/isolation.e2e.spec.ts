import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { renderOpenApi } from "../../src/openapi/render";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SESSAO_INVALIDA } from "../../src/sessions/sessions.service";
import { createTestApp, testEnv } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";

type Server = ReturnType<INestApplication["getHttpServer"]>;

async function cookieAdmin(server: Server): Promise<string> {
  const r = await request(server).post("/api/admin/login").send({ usuario: "admin", senha: "admin-teste" });
  expect(r.status, r.text).toBe(200);
  const raw = r.headers["set-cookie"] as unknown as string[];
  return raw.find((c) => c.startsWith("gb_admin="))!.split(";")[0]!;
}

const accessCookie = (l: LoggedIn) => l.cookies.find((c) => c.startsWith("gb_access="))!;

describe("admin: isolamento do produto", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let admin: string;
  let qa: LoggedIn;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    admin = await cookieAdmin(server);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    qa = await login(server, "qa_user");
  });

  describe("tokens cruzados", () => {
    it("o Bearer de um usuário de teste não abre o admin", async () => {
      const r = await request(server).get("/api/admin/me").set("Authorization", `Bearer ${qa.accessToken}`);
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    });

    it("o cookie gb_access de um usuário de teste não abre o admin", async () => {
      const r = await request(server).get("/api/admin/me").set("Cookie", qa.cookies);
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    });

    it("um JWT do admin assinado com a SECRET_KEY crua não vale", async () => {
      const agora = Math.floor(Date.now() / 1000);
      const falso = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setAudience("gamebug-admin")
        .setSubject("admin")
        .setJti(randomUUID())
        .setIssuedAt(agora)
        .setExpirationTime(agora + 3600)
        .sign(new TextEncoder().encode(testEnv().SECRET_KEY));
      const r = await request(server).get("/api/admin/me").set("Cookie", `gb_admin=${falso}`);
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    });

    it("o cookie do admin não autentica no produto", async () => {
      for (const rota of ["/api/cart", "/api/auth/me"]) {
        const r = await request(server).get(rota).set("Cookie", admin);
        expect(r.status, rota).toBe(401);
        expect(r.body.detail, rota).toBe(SESSAO_INVALIDA);
      }
    });

    it("com um fora_do_ar ativo na sessão cujo gb_access vai junto, o admin responde 200", async () => {
      const disparo = await request(server)
        .post("/api/test/incident")
        .set("Authorization", `Bearer ${qa.accessToken}`)
        .send({ tipo: "fora_do_ar" });
      expect(disparo.status, disparo.text).toBe(201);
      // O produto está fora do ar para essa sessão...
      expect((await request(server).get("/api/cart").set("Cookie", accessCookie(qa))).status).toBe(503);
      // ...e o admin, não.
      const r = await request(server)
        .get("/api/admin/me")
        .set("Cookie", [admin, accessCookie(qa)]);
      expect(r.status, r.text).toBe(200);
      expect(r.body.usuario).toBe("admin");
    });
  });

  it("o admin não deixa rastro na sessão do produto (last_seen_at não muda)", async () => {
    const antes = new Date("2020-01-01T00:00:00Z");
    await prisma.testSession.update({ where: { id: qa.sessionId }, data: { lastSeenAt: antes } });
    const r = await request(server)
      .get("/api/admin/me")
      .set("Cookie", [admin, accessCookie(qa)]);
    expect(r.status, r.text).toBe(200);
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(depois.lastSeenAt.toISOString()).toBe(antes.toISOString());
  });

  describe("OpenAPI público", () => {
    it("não tem caminho, tag nem schema do admin", async () => {
      const r = await request(server).get("/api/openapi.json");
      expect(r.status).toBe(200);
      const doc = r.body as {
        paths: Record<string, unknown>;
        tags?: { name: string }[];
        components?: { schemas?: Record<string, unknown> };
      };
      expect(Object.keys(doc.paths).filter((p) => p.startsWith("/api/admin"))).toEqual([]);
      expect((doc.tags ?? []).map((t) => t.name)).not.toContain("Admin");
      const usadas = Object.values(doc.paths).flatMap((ops) =>
        Object.values(ops as Record<string, { tags?: string[] }>).flatMap((op) => op.tags ?? []),
      );
      expect(usadas).not.toContain("Admin");
      expect(Object.keys(doc.components?.schemas ?? {}).filter((n) => n.startsWith("Admin"))).toEqual([]);
      // As rotas do produto continuam lá.
      expect(doc.paths).toHaveProperty("/api/health");
      expect(doc.paths).toHaveProperty("/api/auth/login");
    });

    it("o documento renderizado continua igual ao openapi.json versionado", () => {
      expect(renderOpenApi(app)).toBe(readFileSync(join(process.cwd(), "openapi.json"), "utf8"));
    });
  });
});
