import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PACKS } from "../../src/bugs/packs";
import { PrismaService } from "../../src/prisma/prisma.service";
import { PROFILES } from "../../src/users/profiles";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { adminCookie } from "../helpers/admin";
import { login, SENHA_TESTE } from "../helpers/login";

type Server = ReturnType<INestApplication["getHttpServer"]>;

describe("admin: usuários de teste próprios", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let cookie: string;

  const admin = {
    get: () => request(server).get("/api/admin/users").set("Cookie", cookie),
    post: (body: object) => request(server).post("/api/admin/users").set("Cookie", cookie).send(body),
    del: (usuario: string) => request(server).delete(`/api/admin/users/${usuario}`).set("Cookie", cookie),
    pack: (nome: string, bugs: string[]) =>
      request(server).post("/api/admin/packs").set("Cookie", cookie).send({ nome, bugs }),
    putPack: (nome: string, bugs: string[]) =>
      request(server).put(`/api/admin/packs/${nome}`).set("Cookie", cookie).send({ bugs }),
  };
  const entrar = (usuario: string, extra: object = {}) =>
    request(server)
      .post("/api/auth/login")
      .send({ usuario, senha: SENHA_TESTE, ...extra });
  const sessao = (id: string) => prisma.testSession.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    cookie = await adminCookie(server);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    expect((await admin.pack("meu_pacote", ["CHK_TOTAL_CENTAVO", "CAT_BUSCA_LENTA"])).status).toBe(201);
  });

  it("GET lista os 12 fixos, os próprios e as contas do cadastro", async () => {
    const reg = await request(server)
      .post("/api/auth/register")
      .send({ nome: "Ana Teste", email: "ana@exemplo.test", senha: "segredo123" });
    expect(reg.status, reg.text).toBe(201);
    const r = await admin.get();
    expect(r.status, r.text).toBe(200);
    expect(r.body.fixos).toHaveLength(12);
    expect((r.body.fixos as { usuario: string }[]).map((u) => u.usuario)).toEqual(Object.keys(PROFILES));
    expect(r.body.fixos).toContainEqual({ usuario: "chaos_user", tipo: "chaos", pacote: null });
    expect(r.body.fixos).toContainEqual({ usuario: "rental_bug_user", tipo: "fixed", pacote: "rental" });
    expect(r.body.proprios).toEqual([]);
    expect(r.body.contas).toHaveLength(1);
    expect(r.body.contas[0]).toMatchObject({ email: "ana@exemplo.test", status: "pendente" });
    expect(Number.isNaN(Date.parse(r.body.contas[0].criado_em))).toBe(false);
  });

  it("POST cria (201, sem sessão ainda); nomes repetidos → 409; pacote inexistente → 422; fixo aceito", async () => {
    const r = await admin.post({ usuario: "cenario_1", pacote: "meu_pacote" });
    expect(r.status, r.text).toBe(201);
    expect(r.body).toMatchObject({ usuario: "cenario_1", pacote: "meu_pacote", ultima_sessao: null });
    expect(Number.isNaN(Date.parse(r.body.criado_em))).toBe(false);

    for (const usuario of ["qa_user", "admin", "cenario_1"]) {
      const c = await admin.post({ usuario, pacote: "meu_pacote" });
      expect(c.status, usuario).toBe(409);
      expect(c.body.detail).toBe("Já existe um usuário com esse nome.");
    }

    const semPacote = await admin.post({ usuario: "cenario_2", pacote: "nao_tem" });
    expect(semPacote.status).toBe(422);
    expect(semPacote.body.detail).toBe("Pacote não encontrado: nao_tem.");
    expect((semPacote.body.errors as { campo: string }[]).map((e) => e.campo)).toEqual(["pacote"]);

    expect((await admin.post({ usuario: "Cenario", pacote: "meu_pacote" })).status).toBe(422);
    expect((await admin.post({ usuario: "cenario_3", pacote: "rental" })).status).toBe(201);
    expect(((await admin.get()).body.proprios as { usuario: string }[]).map((u) => u.usuario)).toEqual([
      "cenario_1",
      "cenario_3",
    ]);
  });

  it("login do usuário próprio: bugs do pacote, sem seed (mesmo informada); senha errada ou inexistente → 401", async () => {
    await admin.post({ usuario: "cenario_1", pacote: "meu_pacote" });
    await admin.post({ usuario: "cenario_3", pacote: "rental" });

    const l = await login(server, "cenario_1", { seed: "abc" });
    expect(await sessao(l.sessionId)).toMatchObject({
      username: "cenario_1",
      seed: null,
      accountId: null,
      activeBugs: ["CAT_BUSCA_LENTA", "CHK_TOTAL_CENTAVO"],
    });
    const evento = await prisma.sessionEvent.findFirst({ where: { sessionId: l.sessionId } });
    expect(evento).toMatchObject({ kind: "area", area: "autenticacao" });

    const fixo = await login(server, "cenario_3");
    expect((await sessao(fixo.sessionId)).activeBugs).toEqual([...PACKS.rental].sort());

    for (const r of [await entrar("cenario_1", { senha: "errada" }), await entrar("cenario_x")]) {
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe("Usuário ou senha inválidos.");
    }
  });

  it("mudança no pacote vale no próximo login; a sessão aberta mantém os bugs antigos", async () => {
    await admin.post({ usuario: "cenario_1", pacote: "meu_pacote" });
    const antiga = await login(server, "cenario_1");
    expect((await admin.putPack("meu_pacote", ["CAT_AVALIACOES_LENTAS"])).status).toBe(200);
    expect((await sessao(antiga.sessionId)).activeBugs).toEqual(["CAT_BUSCA_LENTA", "CHK_TOTAL_CENTAVO"]);
    const nova = await login(server, "cenario_1");
    expect((await sessao(nova.sessionId)).activeBugs).toEqual(["CAT_AVALIACOES_LENTAS"]);
  });

  it("DELETE encerra as sessões abertas (usuario_removido), mantém o histórico e barra o login", async () => {
    await admin.post({ usuario: "cenario_1", pacote: "meu_pacote" });
    const l = await login(server, "cenario_1");
    expect(
      (await request(server).get("/api/auth/me").set("Authorization", `Bearer ${l.accessToken}`)).status,
    ).toBe(200);

    expect((await admin.del("cenario_1")).status).toBe(204);
    const me = await request(server).get("/api/auth/me").set("Authorization", `Bearer ${l.accessToken}`);
    expect(me.status).toBe(401);
    const s = await sessao(l.sessionId);
    expect(s.revokeReason).toBe("usuario_removido");
    expect(s.revokedAt).not.toBeNull();
    expect(await prisma.refreshToken.count({ where: { sessionId: l.sessionId } })).toBe(0);
    expect((await entrar("cenario_1")).status).toBe(401);

    const fixo = await admin.del("qa_user");
    expect(fixo.status).toBe(403);
    expect(fixo.body.detail).toBe("Usuários fixos não podem ser removidos.");
    const nao = await admin.del("nao_tem");
    expect(nao.status).toBe(404);
    expect(nao.body.detail).toBe("Usuário não encontrado.");
  });

  it("recriado com o mesmo nome herda o histórico de sessões (ultima_sessao)", async () => {
    await admin.post({ usuario: "cenario_1", pacote: "meu_pacote" });
    const l = await login(server, "cenario_1");
    const inicio = (await sessao(l.sessionId)).startedAt.toISOString();
    expect((await admin.get()).body.proprios[0].ultima_sessao).toBe(inicio);
    await admin.del("cenario_1");

    const recriado = await admin.post({ usuario: "cenario_1", pacote: "rental" });
    expect(recriado.body.ultima_sessao).toBe(inicio);
    expect((await admin.get()).body.proprios).toEqual([
      expect.objectContaining({ usuario: "cenario_1", pacote: "rental", ultima_sessao: inicio }),
    ]);
  });

  it("sem o cookie do admin → 401 em todas", async () => {
    const semCookie = [
      request(server).get("/api/admin/users"),
      request(server).post("/api/admin/users").send({ usuario: "cenario_1", pacote: "meu_pacote" }),
      request(server).delete("/api/admin/users/cenario_1"),
    ];
    for (const r of await Promise.all(semCookie)) {
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    }
  });
});
