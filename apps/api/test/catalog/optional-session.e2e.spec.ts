import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

describe("sessão opcional nas rotas do catálogo", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("sem token: 200 anônimo", async () => {
    const r = await request(server).get("/api/games");
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(40);
  });

  it("token válido: sessão usada e atividade marcada", async () => {
    const l = await login(server, "qa_user");
    await prisma.testSession.update({
      where: { id: l.sessionId },
      data: { lastActivityAt: new Date(Date.now() - 10 * 60_000) },
    });
    const r = await request(server)
      .get("/api/games/cavaleiros-da-aurora")
      .set("Authorization", `Bearer ${l.accessToken}`);
    expect(r.status).toBe(200);
    expect(r.body.promocao_termina_em).not.toBeNull();
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.lastActivityAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("token adulterado → 401", async () => {
    const r = await request(server).get("/api/games").set("Authorization", "Bearer lixo.lixo.lixo");
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe("Sessão expirada ou inválida.");
  });

  it("token vencido pelo relógio do login → 401", async () => {
    const l = await login(server, "qa_user");
    await request(server)
      .post("/api/test/clock/advance")
      .set("Authorization", `Bearer ${l.accessToken}`)
      .send({ minutos: 16, afeta_login: true });
    expect(
      (await request(server).get("/api/games").set("Authorization", `Bearer ${l.accessToken}`)).status,
    ).toBe(401);
  });

  it("cookie de sessão revogada → 401", async () => {
    const l = await login(server, "qa_user");
    await request(server).post("/api/auth/logout").set("Authorization", `Bearer ${l.accessToken}`);
    expect((await request(server).get("/api/home").set("Cookie", l.cookies)).status).toBe(401);
  });
});
