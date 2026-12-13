import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_CREDENCIAL, MSG_ADMIN_LOGIN, MSG_ADMIN_TENTATIVAS } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { REAL_NOW } from "../../src/common/real-now";
import { createTestApp } from "../helpers/create-test-app";

const SENHA = "admin-teste";
const OITO_HORAS = 8 * 3_600_000;

type Server = ReturnType<INestApplication["getHttpServer"]>;

/** App com o REAL_NOW trocado por um relógio simulado (hora real congelada, avançada à mão). */
async function appComRelogio(relogio: { t: number }): Promise<INestApplication> {
  return createTestApp({
    configure: (b) => b.overrideProvider(REAL_NOW).useValue(() => new Date(relogio.t)),
  });
}

function setCookies(r: request.Response): string[] {
  const raw = r.headers["set-cookie"] as unknown as string[] | string | undefined;
  return Array.isArray(raw) ? raw : raw ? [raw] : [];
}

const entrar = (server: Server, body: object) => request(server).post("/api/admin/login").send(body);

/** Login certo; devolve o par `gb_admin=...` para o cabeçalho Cookie. */
async function cookieAdmin(server: Server): Promise<string> {
  const r = await entrar(server, { usuario: "admin", senha: SENHA });
  expect(r.status, r.text).toBe(200);
  return setCookies(r)
    .find((c) => c.startsWith("gb_admin="))!
    .split(";")[0]!;
}

describe("admin: login, me e logout", () => {
  const relogio = { t: Date.now() };
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    app = await appComRelogio(relogio);
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(() => {
    relogio.t = Date.now();
  });

  it("login certo: 200 com o admin, a validade de 8 h e o cookie gb_admin", async () => {
    const r = await entrar(server, { usuario: "admin", senha: SENHA });
    expect(r.status, r.text).toBe(200);
    expect(r.body.usuario).toBe("admin");
    expect(Math.abs(new Date(r.body.expira_em as string).getTime() - (relogio.t + OITO_HORAS))).toBeLessThan(
      5_000,
    );
    const cookie = setCookies(r).find((c) => c.startsWith("gb_admin="));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Strict/i);
    expect(cookie).toMatch(/;\s*Path=\/api\/admin(;|$)/);
    expect(cookie).toMatch(/;\s*Max-Age=28800(;|$)/);
    expect(cookie).not.toMatch(/;\s*Secure/i);
  });

  it("login por https (X-Forwarded-Proto) grava o cookie com Secure", async () => {
    const r = await request(server)
      .post("/api/admin/login")
      .set("X-Forwarded-Proto", "https")
      .send({ usuario: "admin", senha: SENHA });
    expect(r.status, r.text).toBe(200);
    expect(setCookies(r).find((c) => c.startsWith("gb_admin="))).toMatch(/;\s*Secure/i);
  });

  it("senha errada → 401 com a mensagem fixa e sem cookie", async () => {
    const r = await entrar(server, { usuario: "admin", senha: "errada" });
    expect(r.status).toBe(401);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body.detail).toBe(MSG_ADMIN_CREDENCIAL);
    expect(setCookies(r).some((c) => c.startsWith("gb_admin="))).toBe(false);
  });

  it("usuário diferente de admin (maiúscula) → 401 com o mesmo texto", async () => {
    const r = await entrar(server, { usuario: "Admin", senha: SENHA });
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe(MSG_ADMIN_CREDENCIAL);
  });

  it("corpo sem senha → 422", async () => {
    const r = await entrar(server, { usuario: "admin" });
    expect(r.status).toBe(422);
    expect(r.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ campo: "senha" })]));
  });

  it("campo a mais → 422", async () => {
    const r = await entrar(server, { usuario: "admin", senha: SENHA, seed: "x" });
    expect(r.status).toBe(422);
  });

  it("me com o cookie → 200; sem o cookie → 401", async () => {
    const cookie = await cookieAdmin(server);
    const ok = await request(server).get("/api/admin/me").set("Cookie", cookie);
    expect(ok.status, ok.text).toBe(200);
    expect(ok.body.usuario).toBe("admin");
    expect(typeof ok.body.expira_em).toBe("string");

    const sem = await request(server).get("/api/admin/me");
    expect(sem.status).toBe(401);
    expect(sem.body.detail).toBe(MSG_ADMIN_LOGIN);
  });

  it("logout → 204, apaga o cookie e o mesmo token deixa de valer", async () => {
    const cookie = await cookieAdmin(server);
    const r = await request(server).post("/api/admin/logout").set("Cookie", cookie);
    expect(r.status).toBe(204);
    const apagado = setCookies(r).find((c) => c.startsWith("gb_admin="));
    expect(apagado).toMatch(/^gb_admin=;/);
    expect(apagado).toMatch(/;\s*Path=\/api\/admin(;|$)/);
    expect(apagado).toMatch(/Expires=Thu, 01 Jan 1970/);

    const depois = await request(server).get("/api/admin/me").set("Cookie", cookie);
    expect(depois.status).toBe(401);
    expect(depois.body.detail).toBe(MSG_ADMIN_LOGIN);
  });

  it("logout sem o cookie → 401", async () => {
    const r = await request(server).post("/api/admin/logout");
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
  });

  it("o token vence 8 h depois em hora real, sem renovação", async () => {
    const cookie = await cookieAdmin(server);
    relogio.t += OITO_HORAS - 1_000;
    expect((await request(server).get("/api/admin/me").set("Cookie", cookie)).status).toBe(200);
    relogio.t += 2_000;
    const r = await request(server).get("/api/admin/me").set("Cookie", cookie);
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
  });
});

describe("admin: bloqueio de tentativas", () => {
  const relogio = { t: Date.now() };
  let app: INestApplication;
  let server: Server;

  // App novo: as senhas erradas dos outros testes não contam aqui.
  beforeAll(async () => {
    app = await appComRelogio(relogio);
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());

  it("5 erradas → 401; a 6ª, mesmo certa, → 429 com Retry-After; 61 s depois a certa entra", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await entrar(server, { usuario: "admin", senha: `errada-${i}` });
      expect(r.status, `tentativa ${i + 1}`).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_CREDENCIAL);
    }

    const bloqueado = await entrar(server, { usuario: "admin", senha: SENHA });
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(bloqueado.body.detail).toBe(MSG_ADMIN_TENTATIVAS);
    expect(setCookies(bloqueado).some((c) => c.startsWith("gb_admin="))).toBe(false);
    const retry = Number(bloqueado.headers["retry-after"]);
    expect(Number.isInteger(retry)).toBe(true);
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(60);

    relogio.t += 61_000;
    const liberado = await entrar(server, { usuario: "admin", senha: SENHA });
    expect(liberado.status, liberado.text).toBe(200);
  });

  it("o Retry-After conta até a tentativa errada mais antiga sair da janela", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await entrar(server, { usuario: "admin", senha: "errada" })).status).toBe(401);
      relogio.t += 10_000;
    }
    // A mais antiga foi há 50 s: sai da janela em 10 s.
    const r = await entrar(server, { usuario: "admin", senha: SENHA });
    expect(r.status).toBe(429);
    expect(r.headers["retry-after"]).toBe("10");

    relogio.t += 10_000;
    // Só 4 na janela: a certa entra e limpa o IP.
    expect((await entrar(server, { usuario: "admin", senha: SENHA })).status).toBe(200);
    for (let i = 0; i < 4; i++) {
      expect((await entrar(server, { usuario: "admin", senha: "errada" })).status).toBe(401);
    }
    expect((await entrar(server, { usuario: "admin", senha: SENHA })).status).toBe(200);
  });
});
