import type { INestApplication } from "@nestjs/common";
import { meResponseSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { cookiePairs, login, refresh } from "../helpers/login";

describe("me e logout", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("me por Bearer e por cookie", async () => {
    const l = await login(server, "qa_user");
    const porBearer = await request(server)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${l.accessToken}`);
    expect(porBearer.status).toBe(200);
    expect(meResponseSchema.safeParse(porBearer.body).success).toBe(true);
    expect(porBearer.body).toMatchObject({
      usuario: { login: "qa_user", nome: "qa_user", tipo: "pre_cadastrado" },
      sessao: { id: l.sessionId, seed: null },
    });
    const inicio = Date.parse(porBearer.body.sessao.inicio);
    expect(Date.parse(porBearer.body.sessao.expira_em) - inicio).toBe(2 * 3600_000);

    const porCookie = await request(server).get("/api/auth/me").set("Cookie", l.cookies);
    expect(porCookie.status).toBe(200);
    expect(porCookie.body.sessao.id).toBe(l.sessionId);
  });

  it("me não traz bugs", async () => {
    const l = await login(server, "auth_bug_user");
    const r = await request(server).get("/api/auth/me").set("Authorization", `Bearer ${l.accessToken}`);
    expect(r.status).toBe(200);
    expect(r.text).not.toMatch(/activeBugs|active_bugs|AUTH_/);
  });

  it("me sem sessão → 401", async () => {
    const r = await request(server).get("/api/auth/me");
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe("Sessão expirada ou inválida.");
  });

  it("logout revoga: Bearer antigo → 401 e refresh antigo → 401", async () => {
    const l = await login(server, "qa_user");
    const out = await request(server).post("/api/auth/logout").set("Cookie", l.cookies);
    expect(out.status).toBe(204);
    const apagados = (out.headers["set-cookie"] as unknown as string[]).join(";");
    expect(apagados).toMatch(/gb_access=;/);
    expect(apagados).toMatch(/gb_refresh=;/);
    expect(cookiePairs(out)).toEqual([]);

    const me = await request(server).get("/api/auth/me").set("Authorization", `Bearer ${l.accessToken}`);
    expect(me.status).toBe(401);
    expect((await refresh(server, l)).r.status).toBe(401);
    const s = await app.get(PrismaService).testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.revokeReason).toBe("logout");
  });

  it("logout só com Bearer também revoga", async () => {
    const l = await login(server, "qa_user");
    expect(
      (await request(server).post("/api/auth/logout").set("Authorization", `Bearer ${l.accessToken}`)).status,
    ).toBe(204);
    const me = await request(server).get("/api/auth/me").set("Authorization", `Bearer ${l.accessToken}`);
    expect(me.status).toBe(401);
  });

  it("logout sem sessão → 204", async () => {
    expect((await request(server).post("/api/auth/logout")).status).toBe(204);
    expect((await request(server).post("/api/auth/logout").set("Cookie", "gb_access=lixo")).status).toBe(204);
  });
});
