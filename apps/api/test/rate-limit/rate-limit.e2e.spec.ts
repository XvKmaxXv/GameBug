import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { MSG_FORA_DO_AR } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { SENHA_TESTE } from "../helpers/login";

type Server = ReturnType<INestApplication["getHttpServer"]>;

const DETAIL = /^Muitas requisições deste endereço\. Tente de novo em \d+ s\.$/;

/** O 429 do limite: Problem Details com `Retry-After` inteiro entre 1 e 60, igual ao segundo do `detail`. */
function limitado(r: request.Response): void {
  expect(r.status, r.text).toBe(429);
  expect(r.headers["content-type"]).toMatch(/^application\/problem\+json/);
  expect(r.body).toMatchObject({ type: "about:blank", title: "Muitas requisições", status: 429 });
  expect(r.body.detail).toMatch(DETAIL);
  const retry = Number(r.headers["retry-after"]);
  expect(Number.isInteger(retry)).toBe(true);
  expect(retry).toBeGreaterThanOrEqual(1);
  expect(retry).toBeLessThanOrEqual(60);
  expect(r.body.detail).toBe(`Muitas requisições deste endereço. Tente de novo em ${retry} s.`);
}

/** Requisições vindas de um IP escolhido (o proxy confiável é o próprio teste, com TRUST_PROXY_HOPS=1). */
const de = (server: Server, ip: string) => ({
  get: (url: string) => request(server).get(url).set("X-Forwarded-For", ip),
  post: (url: string) => request(server).post(url).set("X-Forwarded-For", ip),
  delete: (url: string) => request(server).delete(url).set("X-Forwarded-For", ip),
});

async function loginDe(server: Server, ip: string, usuario: string): Promise<string> {
  const r = await de(server, ip).post("/api/auth/login").send({ usuario, senha: SENHA_TESTE });
  expect(r.status, r.text).toBe(200);
  return r.body.access_token as string;
}

describe("limite de requisições por IP", () => {
  describe("limite geral (5 por minuto)", () => {
    let app: INestApplication;
    let server: Server;
    beforeAll(async () => {
      app = await createTestApp({ env: { RATE_LIMIT_PER_MINUTE: "5" } });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());

    it("5 passam e a 6ª responde 429 em Problem Details; health e admin ficam fora", async () => {
      const ip = "10.0.0.1";
      for (let i = 0; i < 5; i++) expect((await de(server, ip).get("/api/games")).status).toBe(200);
      limitado(await de(server, ip).get("/api/games"));
      // Outra rota conta no mesmo contador do IP.
      limitado(await de(server, ip).get("/api/genres"));

      expect((await de(server, ip).get("/api/health")).status).toBe(200);
      const admin = await de(server, ip).post("/api/admin/login").send({ usuario: "admin", senha: "errada" });
      expect(admin.status, admin.text).toBe(401);
    });

    it("o login conta também no limite geral", async () => {
      const ip = "10.0.0.4";
      for (let i = 0; i < 5; i++) {
        const r = await de(server, ip).post("/api/auth/login").send({ usuario: "qa_user", senha: "errada" });
        expect(r.status, r.text).toBe(401);
      }
      limitado(await de(server, ip).get("/api/games"));
    });

    it("as rotas do admin, com o cookie, ficam fora do limite e não gastam o contador do IP", async () => {
      const ip = "10.0.0.5";
      const login = await de(server, ip)
        .post("/api/admin/login")
        .send({ usuario: "admin", senha: "admin-teste" });
      expect(login.status, login.text).toBe(200);
      const cookie = ((login.headers["set-cookie"] as unknown as string[]) ?? [])
        .find((c) => c.startsWith("gb_admin="))!
        .split(";")[0]!;
      for (let i = 0; i < 8; i++) {
        const r = await de(server, ip).get("/api/admin/sessions").set("Cookie", cookie);
        expect(r.status, r.text).toBe(200);
      }
      for (let i = 0; i < 5; i++) expect((await de(server, ip).get("/api/games")).status).toBe(200);
      limitado(await de(server, ip).get("/api/games"));
    });

    it("cada IP tem o próprio contador", async () => {
      for (let i = 0; i < 5; i++) expect((await de(server, "10.0.0.2").get("/api/games")).status).toBe(200);
      limitado(await de(server, "10.0.0.2").get("/api/games"));
      expect((await de(server, "10.0.0.3").get("/api/games")).status).toBe(200);
    });
  });

  describe("limite de login (2 por minuto)", () => {
    let app: INestApplication;
    let server: Server;
    beforeAll(async () => {
      app = await createTestApp({ env: { RATE_LIMIT_PER_MINUTE: "100", RATE_LIMIT_LOGIN_PER_MINUTE: "2" } });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());

    it("2 logins passam, o 3º responde 429 e o resto do site continua", async () => {
      const ip = "10.0.1.1";
      const errado = () =>
        de(server, ip).post("/api/auth/login").send({ usuario: "qa_user", senha: "errada" });
      expect((await errado()).status).toBe(401);
      expect((await errado()).status).toBe(401);
      limitado(await errado());
      expect((await de(server, ip).get("/api/games")).status).toBe(200);
    });

    it("as rotas de cadastro e recuperação contam no mesmo limite de login", async () => {
      const ip = "10.0.1.2";
      expect((await de(server, ip).post("/api/auth/register").send({})).status).toBe(422);
      expect((await de(server, ip).post("/api/auth/password/forgot").send({})).status).toBe(422);
      limitado(await de(server, ip).post("/api/auth/confirm").send({}));
      limitado(await de(server, ip).post("/api/auth/confirm/resend").send({}));
      limitado(await de(server, ip).post("/api/auth/password/reset").send({}));
      limitado(await de(server, ip).post("/api/auth/login").send({}));
    });
  });

  describe("desligado (padrão)", () => {
    let app: INestApplication;
    let server: Server;
    beforeAll(async () => {
      app = await createTestApp();
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());

    it("50 requisições seguidas sem 429", async () => {
      for (let i = 0; i < 50; i++) expect((await de(server, "10.0.2.1").get("/api/games")).status).toBe(200);
      for (let i = 0; i < 10; i++) {
        const r = await de(server, "10.0.2.1")
          .post("/api/auth/login")
          .send({ usuario: "qa_user", senha: "x" });
        expect(r.status).toBe(401);
      }
    });
  });

  describe("o 429 chega igual para todos os usuários (limite 3)", () => {
    let app: INestApplication;
    let server: Server;
    const sleep = vi.fn(async (_ms: number) => {});
    beforeAll(async () => {
      app = await createTestApp({
        env: { RATE_LIMIT_PER_MINUTE: "3" },
        configure: (b) => b.overrideProvider(SLEEP).useValue(sleep),
      });
      server = app.getHttpServer();
      await truncateAll(app.get(PrismaService));
    });
    afterAll(async () => app.close());

    it.each([
      ["flaky_user", "10.0.3.1"],
      ["slow_user", "10.0.3.2"],
      ["qa_user", "10.0.3.3"],
    ])("%s recebe o 429 em Problem Details", async (usuario, ip) => {
      const token = await loginDe(server, ip, usuario); // 1ª
      const me = () => de(server, ip).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      expect((await me()).status).toBe(200); // 2ª
      expect((await me()).status).toBe(200); // 3ª
      limitado(await me()); // 4ª
    });

    it("com lentidão em andamento, o 429 chega depois do atraso do incidente", async () => {
      const ip = "10.0.3.4";
      const token = await loginDe(server, ip, "qa_user"); // 1ª
      const auth = { Authorization: `Bearer ${token}` };
      const r = await de(server, ip)
        .post("/api/test/incident")
        .set(auth)
        .send({ tipo: "lentidao", segundos: 60 });
      expect(r.status, r.text).toBe(201); // 2ª
      sleep.mockClear();
      expect((await de(server, ip).get("/api/auth/me").set(auth)).status).toBe(200); // 3ª
      limitado(await de(server, ip).get("/api/auth/me").set(auth)); // 4ª
      expect(sleep).toHaveBeenCalledTimes(2);
    });

    it("com o site fora do ar, o 503 do incidente vem antes do limite e não conta nele", async () => {
      const ip = "10.0.3.5";
      const token = await loginDe(server, ip, "qa_user"); // 1ª
      const auth = { Authorization: `Bearer ${token}` };
      const r = await de(server, ip)
        .post("/api/test/incident")
        .set(auth)
        .send({ tipo: "fora_do_ar", segundos: 60 });
      expect(r.status, r.text).toBe(201); // 2ª
      for (let i = 0; i < 5; i++) {
        const fora = await de(server, ip).get("/api/auth/me").set(auth);
        expect(fora.status).toBe(503);
        expect(fora.headers["content-type"]).toMatch(/^application\/problem\+json/);
        expect(fora.body).toMatchObject({ status: 503, detail: MSG_FORA_DO_AR, motivo: "fora_do_ar" });
      }
      // /api/test é isento do incidente: encerra (3ª) e a próxima já esbarra no limite (4ª).
      expect((await de(server, ip).delete("/api/test/incident").set(auth)).status).toBe(204);
      limitado(await de(server, ip).get("/api/auth/me").set(auth));
    });
  });

  describe("OpenAPI", () => {
    type Doc = { paths: Record<string, Record<string, { responses?: Record<string, unknown> }>> };
    const ler = (nome: string) => JSON.parse(readFileSync(join(__dirname, "..", "..", nome), "utf8")) as Doc;
    const operacoes = (doc: Doc) =>
      Object.entries(doc.paths).flatMap(([path, ops]) => Object.values(ops).map((op) => ({ path, op })));

    it("documenta o 429 do limite em todas as rotas, menos o health", () => {
      const doc = ler("openapi.json");
      const r429 = doc.paths["/api/games"]?.["get"]?.responses?.["429"] as { description: string };
      expect(r429.description).toBe(
        "Limite de requisições do site publicado (desligado ao rodar localmente).",
      );
      expect(doc.paths["/api/health"]?.["get"]?.responses?.["429"]).toBeUndefined();
      for (const { path, op } of operacoes(doc)) {
        if (path === "/api/health") continue;
        expect(op.responses?.["429"], path).toBeDefined();
      }
    });

    it("nenhuma rota do admin documenta o 429 do limite", () => {
      for (const { path, op } of [
        ...operacoes(ler("openapi.json")),
        ...operacoes(ler("openapi-admin.json")),
      ]) {
        if (!path.startsWith("/api/admin")) continue;
        const r429 = op.responses?.["429"] as { description?: string } | undefined;
        expect(r429?.description ?? "", path).not.toMatch(/Limite de requisições do site publicado/);
      }
    });
  });
});
