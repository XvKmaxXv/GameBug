import type { INestApplication } from "@nestjs/common";
import { loginResponseSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { type LoggedIn, login, refresh, refreshCookie } from "../helpers/login";

describe("POST /api/auth/refresh", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  const me = (t: string) => request(server).get("/api/auth/me").set("Authorization", `Bearer ${t}`);

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("refresh troca o par e o novo access funciona", async () => {
    const l = await login(server, "qa_user");
    const { r, next } = await refresh(server, l);
    expect(r.status).toBe(200);
    expect(loginResponseSchema.safeParse(r.body).success).toBe(true);
    expect(next!.accessToken).not.toBe(l.accessToken);
    expect(refreshCookie(next!)).not.toBe(refreshCookie(l));
    expect((await me(next!.accessToken)).status).toBe(200);
    expect(next!.sessionId).toBe(l.sessionId);
  });

  it("refresh não conta como atividade", async () => {
    const l = await login(server, "qa_user");
    const antes = (await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } })).lastActivityAt;
    let atual: LoggedIn = l;
    for (let i = 0; i < 3; i++) atual = (await refresh(server, atual)).next!;
    const depois = (await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } }))
      .lastActivityAt;
    expect(depois).toEqual(antes);
  });

  it("reuso após 10 s derruba a sessão", async () => {
    const l = await login(server, "qa_user");
    const { next } = await refresh(server, l);
    // O token antigo foi trocado "há 11 s".
    await prisma.refreshToken.updateMany({
      where: { sessionId: l.sessionId, usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - 11_000) },
    });
    expect((await refresh(server, l)).r.status).toBe(401);
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.revokeReason).toBe("reuso_renovacao");
    expect((await me(next!.accessToken)).status).toBe(401);
    expect((await refresh(server, next!)).r.status).toBe(401);
  });

  it("duas renovações simultâneas com o mesmo cookie: as duas 200 e a sessão segue viva", async () => {
    const l = await login(server, "qa_user");
    const [a, b] = await Promise.all([refresh(server, l), refresh(server, l)]);
    expect([a.r.status, b.r.status]).toEqual([200, 200]);
    expect((await me(a.next!.accessToken)).status).toBe(200);
    expect((await me(b.next!.accessToken)).status).toBe(200);
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } })).revokedAt).toBeNull();
  });

  it("sem cookie ou com cookie inválido → 401", async () => {
    expect((await request(server).post("/api/auth/refresh")).status).toBe(401);
    const r = await request(server).post("/api/auth/refresh").set("Cookie", "gb_refresh=nao-existe");
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe("Sessão expirada ou inválida.");
  });

  it("AUTH_RENOVACAO_INSTAVEL ligado: a 3ª tentativa falha e repetir funciona", async () => {
    let atual: LoggedIn = await login(server, "auth_bug_user");
    for (const tentativa of [1, 2]) {
      const { r, next } = await refresh(server, atual);
      expect(r.status, `tentativa ${tentativa}`).toBe(200);
      atual = next!;
    }
    const terceira = await refresh(server, atual);
    expect(terceira.r.status).toBe(401);
    expect(terceira.r.headers["set-cookie"]).toBeUndefined();
    const quarta = await refresh(server, atual);
    expect(quarta.r.status).toBe(200);
    expect((await me(quarta.next!.accessToken)).status).toBe(200);
  });

  it("AUTH_RENOVACAO_INSTAVEL desligado: 6 renovações seguidas dão 200", async () => {
    let atual: LoggedIn = await login(server, "qa_user");
    for (let i = 1; i <= 6; i++) {
      const { r, next } = await refresh(server, atual);
      expect(r.status, `tentativa ${i}`).toBe(200);
      atual = next!;
    }
  });
});

describe("AUTH_RENOVACAO_INSTAVEL com BUGS_ENABLED=false", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp({ env: { BUGS_ENABLED: "false" } });
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("auth_bug_user renova 6 vezes sem falhar", async () => {
    const server = app.getHttpServer();
    let atual: LoggedIn = await login(server, "auth_bug_user");
    for (let i = 1; i <= 6; i++) {
      const { r, next } = await refresh(server, atual);
      expect(r.status, `tentativa ${i}`).toBe(200);
      atual = next!;
    }
  });
});
