import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const CODIGO_INVALIDO = "Código inválido ou expirado.";
const PACOTE_AUTH = [
  "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
  "AUTH_INATIVIDADE_IGNORADA",
  "AUTH_LOGOUT_NAO_REVOGA",
  "AUTH_RENOVACAO_INSTAVEL",
];

describe("cadastro e confirmação", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  const cadastrar = (email: string, extra: object = {}) =>
    request(server)
      .post("/api/auth/register")
      .set("Origin", "http://127.0.0.1:8080")
      .send({ nome: "Ana Teste", email, senha: "segredo123", ...extra });
  const caixa = async (to: string) =>
    (await request(server).get("/api/inbox").query({ to })).body as {
      assunto: string;
      codigo: string | null;
      links: string[];
    }[];
  const tokenDoLink = (link: string) => new URL(link).searchParams.get("token")!;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("cadastro → e-mail com código de 6 dígitos e link → confirmar por código → login 200", async () => {
    const r = await cadastrar("ana@exemplo.test");
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ email: "ana@exemplo.test", status: "pendente" });

    const [msg] = await caixa("ana@exemplo.test");
    expect(msg!.assunto).toBe("Confirme seu cadastro no GameBug");
    expect(msg!.codigo).toMatch(/^\d{6}$/);
    expect(msg!.links[0]).toMatch(/^http:\/\/127\.0\.0\.1:8080\/confirmar\?token=[\w-]+$/);

    expect(
      (
        await request(server)
          .post("/api/auth/login")
          .send({ usuario: "ana@exemplo.test", senha: "segredo123" })
      ).status,
    ).toBe(403);
    const c = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "ana@exemplo.test", codigo: msg!.codigo });
    expect(c.status).toBe(200);
    expect(c.body).toEqual({ email: "ana@exemplo.test", status: "ativa" });
    await login(server, "ana@exemplo.test", { senha: "segredo123" });
  });

  it("confirmar por link", async () => {
    await cadastrar("link@exemplo.test");
    const [msg] = await caixa("link@exemplo.test");
    const c = await request(server)
      .post("/api/auth/confirm")
      .send({ token: tokenDoLink(msg!.links[0]!) });
    expect(c.status).toBe(200);
    expect(c.body.status).toBe("ativa");
  });

  it("código errado, ou já usado → 422", async () => {
    await cadastrar("erro@exemplo.test");
    const [msg] = await caixa("erro@exemplo.test");
    const errado = msg!.codigo === "000000" ? "111111" : "000000";
    const r = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "erro@exemplo.test", codigo: errado });
    expect(r.status).toBe(422);
    expect(r.body.detail).toBe(CODIGO_INVALIDO);
    await request(server).post("/api/auth/confirm").send({ email: "erro@exemplo.test", codigo: msg!.codigo });
    const de_novo = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "erro@exemplo.test", codigo: msg!.codigo });
    expect(de_novo.status).toBe(422);
  });

  it("código expirado: avançar o relógio da conta 24 h e 1 min → 422", async () => {
    await cadastrar("tarde@exemplo.test");
    const [msg] = await caixa("tarde@exemplo.test");
    const a = await request(server)
      .post("/api/test/account-clock/advance")
      .send({ email: "tarde@exemplo.test", horas: 24, minutos: 1 });
    expect(a.status).toBe(200);
    const r = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "tarde@exemplo.test", codigo: msg!.codigo });
    expect(r.status).toBe(422);
  });

  it("23 h e 59 min ainda vale", async () => {
    await cadastrar("quase@exemplo.test");
    const [msg] = await caixa("quase@exemplo.test");
    await request(server)
      .post("/api/test/account-clock/advance")
      .send({ email: "quase@exemplo.test", horas: 23, minutos: 59 });
    const r = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "quase@exemplo.test", codigo: msg!.codigo });
    expect(r.status).toBe(200);
  });

  it("reenviar invalida o anterior", async () => {
    await cadastrar("reenvio@exemplo.test");
    const [primeiro] = await caixa("reenvio@exemplo.test");
    const rs = await request(server).post("/api/auth/confirm/resend").send({ email: "reenvio@exemplo.test" });
    expect(rs.status).toBe(202);
    const mensagens = await caixa("reenvio@exemplo.test");
    expect(mensagens[0]!.assunto).toBe("Seu novo código de confirmação");
    const velho = await request(server)
      .post("/api/auth/confirm")
      .send({ token: tokenDoLink(primeiro!.links[0]!) });
    expect(velho.status).toBe(422);
    const novo = await request(server)
      .post("/api/auth/confirm")
      .send({ email: "reenvio@exemplo.test", codigo: mensagens[0]!.codigo });
    expect(novo.status).toBe(200);
  });

  it("reenviar para e-mail sem conta → 202 e nenhum e-mail", async () => {
    expect(
      (await request(server).post("/api/auth/confirm/resend").send({ email: "nada@exemplo.test" })).status,
    ).toBe(202);
    expect(await caixa("nada@exemplo.test")).toEqual([]);
  });

  it("e-mail duplicado → 409", async () => {
    await cadastrar("dup@exemplo.test");
    const r = await cadastrar("DUP@exemplo.test");
    expect(r.status).toBe(409);
    expect(r.body.detail).toBe("Este e-mail já está cadastrado.");
  });

  it('" Ana@Exemplo.test " vira "ana@exemplo.test" e o login aceita maiúsculas', async () => {
    const r = await cadastrar(" Ana@Exemplo.test ");
    expect(r.body.email).toBe("ana@exemplo.test");
    const [msg] = await caixa("ana@exemplo.test");
    await request(server).post("/api/auth/confirm").send({ email: "ANA@exemplo.test", codigo: msg!.codigo });
    await login(server, "ANA@exemplo.test", { senha: "segredo123" });
  });

  it.each([
    [{ senha: "semnumero" }, "senha"],
    [{ senha: "12345678" }, "senha"],
    [{ senha: "a1" }, "senha"],
    [{ nome: "A" }, "nome"],
    [{ email: "nao-e-email" }, "email"],
  ])("validação %o → 422 no campo %s", async (extra, campo) => {
    const r = await request(server)
      .post("/api/auth/register")
      .send({ nome: "Ana Teste", email: "v@exemplo.test", senha: "segredo123", ...extra });
    expect(r.status).toBe(422);
    expect((r.body.errors as { campo: string }[]).map((e) => e.campo)).toContain(campo);
  });

  it("conta comum loga sem bugs; conta @auth-bug.test loga com o pacote auth", async () => {
    for (const email of ["comum@exemplo.test", "bug@auth-bug.test"]) {
      await cadastrar(email);
      const [msg] = await caixa(email);
      await request(server).post("/api/auth/confirm").send({ email, codigo: msg!.codigo });
    }
    const comum = await login(server, "comum@exemplo.test", { senha: "segredo123" });
    const bug = await login(server, "bug@auth-bug.test", { senha: "segredo123" });
    const s1 = await prisma.testSession.findUniqueOrThrow({ where: { id: comum.sessionId } });
    const s2 = await prisma.testSession.findUniqueOrThrow({ where: { id: bug.sessionId } });
    expect(s1.activeBugs).toEqual([]);
    expect(s2.activeBugs).toEqual(PACOTE_AUTH);
    const me = await request(server).get("/api/auth/me").set("Authorization", `Bearer ${comum.accessToken}`);
    expect(me.body.usuario).toEqual({
      login: "comum@exemplo.test",
      nome: "Ana Teste",
      tipo: "conta",
      nome_exibicao: "Ana Teste",
      tem_avatar: false,
    });
  });

  it("nenhuma resposta do cadastro traz o gabarito da conta", async () => {
    const r = await cadastrar("gabarito@auth-bug.test");
    expect(r.text).not.toMatch(/AUTH_|activeBugs|active_bugs/);
  });
});
