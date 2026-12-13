import type { INestApplication } from "@nestjs/common";
import { clockStateSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../src/prisma/prisma.service";
import { SandboxRegistry } from "../src/sandbox/sandbox.registry";
import { CurrentSessionGuard } from "../src/sessions/current-session.guard";
import { SessionsService } from "../src/sessions/sessions.service";
import { createTestApp } from "./helpers/create-test-app";
import { truncateAll } from "./helpers/db";
import { fakeSessionGuard } from "./helpers/session-auth";

const AVANCO_INVALIDO = "Avanço inválido: informe um valor positivo de até 3650 dias no total.";

describe("Ferramentas de teste sem sessão", () => {
  let appSemOverride: INestApplication;
  beforeAll(async () => {
    appSemOverride = await createTestApp();
  });
  afterAll(async () => appSemOverride.close());

  it.each([
    ["get", "/api/test/clock"],
    ["post", "/api/test/clock/advance"],
    ["post", "/api/test/clock/reset"],
    ["post", "/api/test/reset"],
    ["get", "/api/session/flags"],
  ] as const)("sem sessão: %s %s → 401", async (method, path) => {
    const r = await request(appSemOverride.getHttpServer())[method](path);
    expect(r.status).toBe(401);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({
      status: 401,
      title: "Não autenticado",
      detail: "Sessão expirada ou inválida.",
    });
  });
});

describe("Ferramentas de teste com sessão", () => {
  let app: INestApplication;
  const auth = fakeSessionGuard(() => app);
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideGuard(CurrentSessionGuard).useValue(auth.guard),
    });
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(app.get(PrismaService));
    auth.use(await app.get(SessionsService).create("qa_user"));
  });

  it("consulta o relógio: sem deslocamento é a hora real", async () => {
    const r = await request(server).get("/api/test/clock");
    expect(r.status).toBe(200);
    expect(clockStateSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.deslocamento_segundos).toBe(0);
    expect(Math.abs(new Date(r.body.agora).getTime() - Date.now())).toBeLessThan(5000);
  });

  it("avançar 8 dias", async () => {
    const r = await request(server).post("/api/test/clock/advance").send({ dias: 8 });
    expect(r.status).toBe(200);
    expect(r.body.deslocamento_segundos).toBe(8 * 86400);
    expect(Math.abs(new Date(r.body.agora).getTime() - (Date.now() + 8 * 86400_000))).toBeLessThan(5000);
  });

  it("avanços válidos se acumulam e persistem", async () => {
    await request(server).post("/api/test/clock/advance").send({ dias: 1 });
    await request(server).post("/api/test/clock/advance").send({ horas: 2, minutos: 30 });
    const r = await request(server).get("/api/test/clock");
    expect(r.body.deslocamento_segundos).toBe(86400 + 2 * 3600 + 30 * 60);
  });

  it.each([{ dias: -1 }, {}, { dias: 0 }, { dias: 4000 }, { dias: "dez" }, { dias: 1.5 }, { semanas: 1 }])(
    "avanço inválido %o -> 422",
    async (b) => {
      const r = await request(server).post("/api/test/clock/advance").send(b);
      expect(r.status).toBe(422);
      expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
      expect(r.body).toMatchObject({ status: 422, title: "Dados inválidos", detail: AVANCO_INVALIDO });
    },
  );

  it("estouro acumulado de 3650 dias -> 422 e o relógio não muda", async () => {
    expect((await request(server).post("/api/test/clock/advance").send({ dias: 3000 })).status).toBe(200);
    const r = await request(server).post("/api/test/clock/advance").send({ dias: 700 });
    expect(r.status).toBe(422);
    expect(r.body.detail).toBe(AVANCO_INVALIDO);
    expect((await request(server).get("/api/test/clock")).body.deslocamento_segundos).toBe(3000 * 86400);
  });

  it("avanços concorrentes na mesma sessão se acumulam todos", async () => {
    const rs = await Promise.all(
      Array.from({ length: 5 }, () => request(server).post("/api/test/clock/advance").send({ dias: 1 })),
    );
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect((await request(server).get("/api/test/clock")).body.deslocamento_segundos).toBe(5 * 86400);
  });

  it("avanços concorrentes não furam o limite de 3650 dias", async () => {
    const rs = await Promise.all(
      Array.from({ length: 3 }, () => request(server).post("/api/test/clock/advance").send({ dias: 2000 })),
    );
    expect(rs.map((r) => r.status).sort()).toEqual([200, 422, 422]);
    expect((await request(server).get("/api/test/clock")).body.deslocamento_segundos).toBe(2000 * 86400);
  });

  it("avanço sem afeta_login não mexe no login", async () => {
    const r = await request(server).post("/api/test/clock/advance").send({ dias: 8 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ deslocamento_segundos: 691200, deslocamento_login_segundos: 0 });
  });

  it("avanço com afeta_login move os dois", async () => {
    const r = await request(server).post("/api/test/clock/advance").send({ minutos: 31, afeta_login: true });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ deslocamento_segundos: 1860, deslocamento_login_segundos: 1860 });
    expect(clockStateSchema.safeParse(r.body).success).toBe(true);
  });

  it("reset volta só o produto", async () => {
    await request(server).post("/api/test/clock/advance").send({ minutos: 31, afeta_login: true });
    const r = await request(server).post("/api/test/clock/reset");
    expect(r.body).toMatchObject({ deslocamento_segundos: 0, deslocamento_login_segundos: 1860 });
    const g = await request(server).get("/api/test/clock");
    expect(g.body).toMatchObject({ deslocamento_segundos: 0, deslocamento_login_segundos: 1860 });
  });

  it("afeta_login não booleano → 422", async () => {
    const r = await request(server).post("/api/test/clock/advance").send({ minutos: 1, afeta_login: "sim" });
    expect(r.status).toBe(422);
  });

  it("reset do relógio volta a 0", async () => {
    await request(server).post("/api/test/clock/advance").send({ dias: 3 });
    const r = await request(server).post("/api/test/clock/reset");
    expect(r.status).toBe(200);
    expect(r.body.deslocamento_segundos).toBe(0);
  });

  it("o relógio é por sessão", async () => {
    const outra = await app.get(SessionsService).create("qa_user");
    await request(server).post("/api/test/clock/advance").send({ dias: 5 });
    auth.use(outra);
    expect((await request(server).get("/api/test/clock")).body.deslocamento_segundos).toBe(0);
  });

  it("reset da caixa de areia", async () => {
    const r = await request(server).post("/api/test/reset");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ resetado: true });
  });

  it("reset da caixa de areia chama os handlers registrados", async () => {
    const chamados: string[] = [];
    app.get(SandboxRegistry).register("area-de-teste", (s) => {
      chamados.push(s.username);
      return Promise.resolve();
    });
    await request(server).post("/api/test/reset");
    expect(chamados).toEqual(["qa_user"]);
  });

  /** Eventos de um tipo (o banco é limpo antes de cada teste: só os da sessão do teste). */
  const eventos = (kind: string) =>
    app.get(PrismaService).sessionEvent.findMany({ where: { kind }, orderBy: { id: "asc" } });

  it("avançar o relógio grava clock_advance, com o at do relógio depois do avanço", async () => {
    expect((await request(server).post("/api/test/clock/advance").send({ dias: 1 })).status).toBe(200);
    const [e, ...resto] = await eventos("clock_advance");
    expect(resto).toHaveLength(0);
    expect(e?.data).toEqual({ segundos: 86400, afeta_login: false });
    expect(e?.area).toBeNull();
    expect(Math.abs(e!.at.getTime() - (Date.now() + 86400_000))).toBeLessThan(5000);
    expect(Math.abs(e!.realAt.getTime() - Date.now())).toBeLessThan(5000);
  });

  it("avanço com afeta_login grava afeta_login true; avanço inválido não grava", async () => {
    await request(server).post("/api/test/clock/advance").send({ minutos: 5, afeta_login: true });
    expect((await request(server).post("/api/test/clock/advance").send({ dias: -1 })).status).toBe(422);
    expect((await eventos("clock_advance")).map((e) => e.data)).toEqual([
      { segundos: 300, afeta_login: true },
    ]);
  });

  it("reset do relógio grava clock_reset com o deslocamento anterior", async () => {
    await request(server).post("/api/test/clock/advance").send({ horas: 2 });
    expect((await request(server).post("/api/test/clock/reset")).status).toBe(200);
    const [e] = await eventos("clock_reset");
    expect(e?.data).toEqual({ deslocamento_anterior_segundos: 7200 });
    expect(Math.abs(e!.at.getTime() - Date.now())).toBeLessThan(5000);
  });

  it("o reset da caixa de areia grava sandbox_reset com a hora real", async () => {
    await request(server).post("/api/test/clock/advance").send({ dias: 3 });
    await request(server).post("/api/test/reset");
    const [e] = await eventos("sandbox_reset");
    expect(e).toBeDefined();
    expect(Math.abs(e!.realAt.getTime() - Date.now())).toBeLessThan(5000);
    expect(Math.abs(e!.at.getTime() - (Date.now() + 3 * 86400_000))).toBeLessThan(5000);
  });

  it("toda requisição com sessão atualiza o último acesso", async () => {
    const prisma = app.get(PrismaService);
    const s = await app.get(SessionsService).create("qa_user");
    await prisma.testSession.update({
      where: { id: s.id },
      data: { lastSeenAt: new Date("2020-01-01T00:00:00Z") },
    });
    auth.use(s);
    await request(server).get("/api/test/clock");
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(Math.abs(depois.lastSeenAt.getTime() - Date.now())).toBeLessThan(5000);
  });

  it("rotas documentadas na tag Ferramentas de teste, com exemplos", async () => {
    const schema = (await request(server).get("/api/openapi.json")).body;
    for (const [path, method] of [
      ["/api/test/clock", "get"],
      ["/api/test/clock/advance", "post"],
      ["/api/test/clock/reset", "post"],
      ["/api/test/reset", "post"],
    ] as const) {
      const op = schema.paths[path]?.[method];
      expect(op?.tags, `${method} ${path}`).toEqual(["Ferramentas de teste"]);
      expect(op?.security, `${method} ${path}`).toEqual([{ bearer: [] }]);
      expect(JSON.stringify(op?.responses?.["200"]), `${method} ${path}`).toMatch(/example/);
      expect(op?.responses?.["401"], `${method} ${path}`).toBeTruthy();
    }
    expect(schema.paths["/api/test/clock/advance"].post.responses["422"]).toBeTruthy();
    expect(JSON.stringify(schema.paths["/api/test/clock/advance"].post.requestBody)).toMatch(/example/);
  });
});
