import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AreasService } from "../../src/areas/areas.service";
import { IncidentsService } from "../../src/incidents/incidents.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";

const JOGO = 3; // vale-dos-ecos

describe("áreas exercitadas por sessão", () => {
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
  afterEach(() => vi.restoreAllMocks());

  const auth = (l: LoggedIn) => ({ Authorization: `Bearer ${l.accessToken}` });
  const eventosArea = (sessionId: string) =>
    prisma.sessionEvent.findMany({ where: { sessionId, kind: "area" }, orderBy: { id: "asc" } });
  const areas = async (sessionId: string) => (await eventosArea(sessionId)).map((e) => e.area).sort();

  it("critério do §8: o site lendo catálogo e pondo no carrinho marca autenticação, catálogo e checkout", async () => {
    const qa = await login(server, "qa_user");
    for (const path of ["/api/auth/me", "/api/session/flags", "/api/cart", "/api/notifications"])
      expect((await request(server).get(path).set(auth(qa))).status, path).toBe(200);
    expect((await request(server).get("/api/games").set(auth(qa))).status).toBe(200);
    expect((await request(server).get(`/api/games/${JOGO}`).set(auth(qa))).status).toBe(200);
    const r = await request(server).post("/api/cart/items").set(auth(qa)).send({ jogo_id: JOGO });
    expect(r.status, r.text).toBeLessThan(300);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "catalogo", "checkout"]);
    for (const e of await eventosArea(qa.sessionId)) expect(e.chave).toBe(`area:${e.area}`);
  });

  it("só as chamadas de toda página: só a autenticação (do login)", async () => {
    const qa = await login(server, "qa_user");
    for (const path of ["/api/auth/me", "/api/session/flags", "/api/cart", "/api/notifications"])
      await request(server).get(path).set(auth(qa));
    expect(await areas(qa.sessionId)).toEqual(["autenticacao"]);
  });

  it("corpo inválido (422) marca a área", async () => {
    const qa = await login(server, "qa_user");
    const r = await request(server).post("/api/cart/items").set(auth(qa)).send({ jogo_id: "abc" });
    expect(r.status).toBe(422);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "checkout"]);
  });

  it("durante o fora_do_ar, o 503 marca a área e os incidentes", async () => {
    const qa = await login(server, "qa_user");
    const d = await request(server).post("/api/test/incident").set(auth(qa)).send({ tipo: "fora_do_ar" });
    expect(d.status, d.text).toBe(201);
    expect((await request(server).get("/api/games").set(auth(qa))).status).toBe(503);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "catalogo", "incidentes"]);
  });

  it("no aviso da manutenção, até uma chamada não marcadora conta para os incidentes", async () => {
    const qa = await login(server, "qa_user");
    const d = await request(server)
      .post("/api/test/incident")
      .set(auth(qa))
      .send({ tipo: "manutencao", aviso_segundos: 300 });
    expect(d.status, d.text).toBe(201);
    expect((await request(server).get("/api/cart").set(auth(qa))).status).toBe(200);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "incidentes"]);
  });

  it("token vencido no relógio do login (401) ainda marca a área", async () => {
    const qa = await login(server, "qa_user");
    const a = await request(server)
      .post("/api/test/clock/advance")
      .set(auth(qa))
      .send({ minutos: 16, afeta_login: true });
    expect(a.status, a.text).toBe(200);
    expect((await request(server).get("/api/orders").set(auth(qa))).status).toBe(401);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "checkout"]);
  });

  it("10 requisições paralelas à mesma área gravam um evento só", async () => {
    const qa = await login(server, "qa_user");
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => request(server).get("/api/plans").set(auth(qa))),
    );
    for (const r of rs) expect(r.status).toBe(200);
    expect((await eventosArea(qa.sessionId)).filter((e) => e.area === "subscription")).toHaveLength(1);
  });

  it("ferramentas de teste e saúde não marcam nada", async () => {
    const qa = await login(server, "qa_user");
    expect((await request(server).get("/api/test/clock").set(auth(qa))).status).toBe(200);
    expect((await request(server).get("/api/health").set(auth(qa))).status).toBe(200);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao"]);
  });

  it("o reset da caixa de areia não apaga os eventos de área", async () => {
    const qa = await login(server, "qa_user");
    await request(server).get("/api/games").set(auth(qa));
    expect((await request(server).post("/api/test/reset").set(auth(qa))).status).toBe(200);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "catalogo"]);
  });

  it("falha ao gravar a área não derruba a requisição", async () => {
    const qa = await login(server, "qa_user");
    vi.spyOn(app.get(AreasService), "record").mockRejectedValue(new Error("banco fora"));
    expect((await request(server).get("/api/games").set(auth(qa))).status).toBe(200);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao"]);
  });

  it("falha ao consultar o incidente no registro só pula o registro", async () => {
    const qa = await login(server, "qa_user");
    // Só a primeira chamada falha (a do registro); o IncidentMiddleware segue com a consulta dele.
    vi.spyOn(app.get(IncidentsService), "current").mockRejectedValueOnce(new Error("banco fora"));
    expect((await request(server).get("/api/games").set(auth(qa))).status).toBe(200);
    expect(await areas(qa.sessionId)).toEqual(["autenticacao", "catalogo"]);
  });

  it("visitante sem token não grava evento", async () => {
    expect((await request(server).get("/api/games")).status).toBe(200);
    expect(await prisma.sessionEvent.count()).toBe(0);
  });

  it("real_at fica na hora real, mesmo com o relógio da sessão 3 dias à frente", async () => {
    const qa = await login(server, "qa_user");
    expect(
      (await request(server).post("/api/test/clock/advance").set(auth(qa)).send({ dias: 3 })).status,
    ).toBe(200);
    await request(server).get("/api/games").set(auth(qa));
    const [catalogo] = (await eventosArea(qa.sessionId)).filter((e) => e.area === "catalogo");
    expect(catalogo).toBeDefined();
    expect(Math.abs(catalogo!.realAt.getTime() - Date.now())).toBeLessThan(5000);
    expect(Math.abs(catalogo!.at.getTime() - (Date.now() + 3 * 86400_000))).toBeLessThan(5000);
  });
});
