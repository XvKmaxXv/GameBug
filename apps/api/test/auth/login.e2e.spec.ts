import { randomBytes, scryptSync } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../src/auth/passwords";
import { CATALOG } from "../../src/bugs/catalog";
import { draw } from "../../src/bugs/engine";
import { PACKS } from "../../src/bugs/packs";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, SENHA_TESTE } from "../helpers/login";

const INVALIDO = "Usuário ou senha inválidos.";
const PACOTE_AUTH = [
  "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
  "AUTH_INATIVIDADE_IGNORADA",
  "AUTH_LOGOUT_NAO_REVOGA",
  "AUTH_RENOVACAO_INSTAVEL",
];

describe("POST /api/auth/login", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("qa_user entra: 200, cookies HttpOnly SameSite=Strict, sessão sem bugs", async () => {
    const r = await request(server).post("/api/auth/login").send({ usuario: "qa_user", senha: SENHA_TESTE });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ token_type: "Bearer" });
    expect(r.body.access_token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(Number.isNaN(Date.parse(r.body.expira_em))).toBe(false);
    const cookies = r.headers["set-cookie"] as unknown as string[];
    const access = cookies.find((c) => c.startsWith("gb_access="))!;
    const refresh = cookies.find((c) => c.startsWith("gb_refresh="))!;
    for (const c of [access, refresh]) {
      expect(c).toMatch(/HttpOnly/i);
      expect(c).toMatch(/SameSite=Strict/i);
      expect(c).not.toMatch(/Secure/i);
    }
    expect(access).toMatch(/Path=\/api(;|$)/);
    expect(refresh).toMatch(/Path=\/api\/auth(;|$)/);
    const sessoes = await prisma.testSession.findMany();
    expect(sessoes).toHaveLength(1);
    expect(sessoes[0]).toMatchObject({ username: "qa_user", activeBugs: [] });
  });

  it("auth_bug_user entra com o pacote auth", async () => {
    const l = await login(server, "auth_bug_user");
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.activeBugs).toEqual(PACOTE_AUTH);
  });

  it("chaos_user com seed grava a seed", async () => {
    const l = await login(server, "chaos_user", { seed: "suite-01" });
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } })).seed).toBe(
      "suite-01",
    );
  });

  it.each([
    ["QA_USER", SENHA_TESTE],
    [" qa_user ", SENHA_TESTE],
    ["qa_user", "senha-de-outro"],
    ["qa_user@x.test", SENHA_TESTE],
    ["ninguem", SENHA_TESTE],
    ["constructor", SENHA_TESTE],
  ])("credencial inválida (%s) → 401 genérico", async (usuario, senha) => {
    const r = await request(server).post("/api/auth/login").send({ usuario, senha });
    expect(r.status).toBe(401);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({ status: 401, detail: INVALIDO });
    expect(r.headers["set-cookie"]).toBeUndefined();
  });

  it("corpo vazio → 422 com os dois campos", async () => {
    const r = await request(server).post("/api/auth/login").send({});
    expect(r.status).toBe(422);
    const campos = (r.body.errors as { campo: string }[]).map((e) => e.campo).sort();
    expect(campos).toEqual(["senha", "usuario"]);
  });

  it("seed inválida → 422", async () => {
    const r = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "chaos_user", senha: SENHA_TESTE, seed: "ab;DROP" });
    expect(r.status).toBe(422);
  });

  it("conta pendente → 403; conta ativa entra pelo e-mail normalizado; senha errada da conta → 401", async () => {
    const passwordHash = await hashPassword("segredo123");
    await prisma.account.create({
      data: { email: "pendente@exemplo.test", name: "Pê", passwordHash, status: "pendente", activeBugs: [] },
    });
    await prisma.account.create({
      data: { email: "ativa@exemplo.test", name: "Ana", passwordHash, status: "ativa", activeBugs: [] },
    });
    const p = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "pendente@exemplo.test", senha: "segredo123" });
    expect(p.status).toBe(403);
    expect(p.body.detail).toBe("Confirme seu e-mail antes de entrar.");

    const a = await login(server, " Ativa@Exemplo.test ", { senha: "segredo123" });
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: a.sessionId } });
    expect(s).toMatchObject({ username: "ativa@exemplo.test", activeBugs: [] });
    expect(s.accountId).not.toBeNull();

    const e = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "ativa@exemplo.test", senha: "errada123" });
    expect(e.status).toBe(401);
    expect(e.body.detail).toBe(INVALIDO);
  });

  it("hash com o custo antigo (p=1) é regravado com o atual no login certo; no errado, não", async () => {
    const sal = randomBytes(16);
    const chave = scryptSync("segredo123", sal, 64, { N: 16384, r: 8, p: 1 });
    const antigo = `scrypt$16384$8$1$${sal.toString("base64")}$${chave.toString("base64")}`;
    await prisma.account.create({
      data: {
        email: "antiga@exemplo.test",
        name: "Ana",
        passwordHash: antigo,
        status: "ativa",
        activeBugs: [],
      },
    });
    const errado = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "antiga@exemplo.test", senha: "errada123" });
    expect(errado.status).toBe(401);
    const intacta = await prisma.account.findUniqueOrThrow({ where: { email: "antiga@exemplo.test" } });
    expect(intacta.passwordHash).toBe(antigo);

    await login(server, "antiga@exemplo.test", { senha: "segredo123" });
    const conta = await prisma.account.findUniqueOrThrow({ where: { email: "antiga@exemplo.test" } });
    expect(conta.passwordHash).toMatch(/^scrypt\$16384\$8\$5\$/);
    expect(await verifyPassword("segredo123", conta.passwordHash)).toBe(true);
  });

  it("conta pendente com senha errada → 401, não 403", async () => {
    await prisma.account.create({
      data: {
        email: "p2@exemplo.test",
        name: "Pê",
        passwordHash: await hashPassword("segredo123"),
        status: "pendente",
        activeBugs: [],
      },
    });
    const r = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "p2@exemplo.test", senha: "x1234567" });
    expect(r.status).toBe(401);
  });
});

describe("POST /api/auth/login: usuários fixos e próprios", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("com um usuário próprio cadastrado, os fixos continuam iguais", async () => {
    await prisma.customPack.create({ data: { name: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"] } });
    await prisma.customUser.create({ data: { username: "cenario_1", pack: "meu_pacote" } });

    const chaos = await login(server, "chaos_user", { seed: "suite-01" });
    expect(await prisma.testSession.findUniqueOrThrow({ where: { id: chaos.sessionId } })).toMatchObject({
      seed: "suite-01",
      activeBugs: draw("suite-01", CATALOG.drawableCodes(), 5),
    });
    const checkout = await login(server, "checkout_bug_user", { seed: "abc" });
    expect(await prisma.testSession.findUniqueOrThrow({ where: { id: checkout.sessionId } })).toMatchObject({
      seed: null,
      activeBugs: [...PACKS.checkout].sort(),
    });
    const qa = await login(server, "qa_user");
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } })).activeBugs).toEqual(
      [],
    );
  });
});

describe("POST /api/auth/login: usuário próprio com BUGS_ENABLED=false", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp({ env: { BUGS_ENABLED: "false" } });
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("entra sem bugs", async () => {
    await prisma.customUser.create({ data: { username: "cenario_1", pack: "rental" } });
    const l = await login(app.getHttpServer(), "cenario_1");
    expect(await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } })).toMatchObject({
      username: "cenario_1",
      seed: null,
      activeBugs: [],
    });
  });
});
