import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { PrismaService } from "../../src/prisma/prisma.service";
import { adminCookie } from "../helpers/admin";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";

type Server = ReturnType<INestApplication["getHttpServer"]>;

const JOGO = 3; // vale-dos-ecos
const PACOTE_AUTH = [
  "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
  "AUTH_INATIVIDADE_IGNORADA",
  "AUTH_LOGOUT_NAO_REVOGA",
  "AUTH_RENOVACAO_INSTAVEL",
];

interface Row {
  id: string;
  usuario: string;
  seed: string | null;
  status: string;
  motivo: string | null;
}
interface Bug {
  codigo: string;
  area: string;
  area_exercitada: boolean;
}

describe("admin: sessões", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let cookie: string;

  const lista = (query: Record<string, string | number> = {}) =>
    request(server).get("/api/admin/sessions").query(query).set("Cookie", cookie);
  const detalhe = (id: string) => request(server).get(`/api/admin/sessions/${id}`).set("Cookie", cookie);
  const auth = (l: LoggedIn) => ({ Authorization: `Bearer ${l.accessToken}` });
  const ids = (r: request.Response) => (r.body.itens as Row[]).map((i) => i.id);
  const inicio = (id: string, iso: string) =>
    prisma.testSession.update({ where: { id }, data: { startedAt: new Date(iso) } });

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    cookie = await adminCookie(server);
  });

  it("20 por página, mais novas primeiro, com o total", async () => {
    const criadas: string[] = [];
    const base = Date.now() - 60_000; // recentes, para continuarem ativas
    for (let i = 0; i < 25; i++) {
      const l = await login(server, "qa_user");
      await inicio(l.sessionId, new Date(base + i * 1000).toISOString());
      criadas.push(l.sessionId);
    }
    const novasPrimeiro = [...criadas].reverse();
    const p1 = await lista();
    expect(p1.status, p1.text).toBe(200);
    expect(p1.body).toMatchObject({ pagina: 1, por_pagina: 20, total: 25 });
    expect(ids(p1)).toEqual(novasPrimeiro.slice(0, 20));
    const p2 = await lista({ pagina: 2 });
    expect(p2.body).toMatchObject({ pagina: 2, por_pagina: 20, total: 25 });
    expect(ids(p2)).toEqual(novasPrimeiro.slice(20));
    expect(p1.body.itens[0]).toMatchObject({
      usuario: "qa_user",
      seed: null,
      bugs: 0,
      status: "ativa",
      motivo: null,
    });
  });

  it("filtros exatos de usuário e seed", async () => {
    expect(
      (
        await request(server)
          .post("/api/admin/packs")
          .set("Cookie", cookie)
          .send({ nome: "p_um", bugs: ["CHK_TOTAL_CENTAVO"] })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(server)
          .post("/api/admin/users")
          .set("Cookie", cookie)
          .send({ usuario: "qa_user2", pacote: "p_um" })
      ).status,
    ).toBe(201);
    const qa = await login(server, "qa_user");
    await login(server, "qa_user2");
    const s1 = await login(server, "chaos_user", { seed: "s-1" });
    await login(server, "chaos_user", { seed: "s-10" });

    const porUsuario = await lista({ usuario: "qa_user" });
    expect(porUsuario.status, porUsuario.text).toBe(200);
    expect(ids(porUsuario)).toEqual([qa.sessionId]);
    const porSeed = await lista({ seed: "s-1" });
    expect(ids(porSeed)).toEqual([s1.sessionId]);
    expect(porSeed.body.itens[0]).toMatchObject({ usuario: "chaos_user", seed: "s-1", bugs: 5 });
  });

  it("Foco 4: de/ate são dias de Brasília", async () => {
    const a = await login(server, "qa_user");
    const b = await login(server, "qa_user");
    await inicio(a.sessionId, "2026-03-10T02:30:00Z"); // 23:30 do dia 09 em Brasília
    await inicio(b.sessionId, "2026-03-10T03:00:00Z"); // 00:00 do dia 10 em Brasília
    expect(ids(await lista({ de: "2026-03-09", ate: "2026-03-09" }))).toEqual([a.sessionId]);
    expect(ids(await lista({ de: "2026-03-10" }))).toEqual([b.sessionId]);
    expect(ids(await lista({ ate: "2026-03-10" }))).toEqual([b.sessionId, a.sessionId]);
    expect(ids(await lista({ ate: "2026-03-09" }))).toEqual([a.sessionId]);
  });

  it("filtros inválidos → 422", async () => {
    for (const q of [{ de: "2026-02-30" }, { pagina: 0 }, { seed: "a b" }]) {
      const r = await lista(q);
      expect(r.status, JSON.stringify(q)).toBe(422);
      expect(r.body.detail).toBe("Os dados enviados são inválidos.");
    }
    const r = await lista({ de: "2026-03-10", ate: "2026-03-09" });
    expect(r.status).toBe(422);
    expect(r.body.detail).toBe("A data inicial não pode ser depois da final.");
    expect(r.body.errors).toEqual([
      { campo: "de", mensagem: "A data inicial não pode ser depois da final." },
    ]);
  });

  it("Foco 5: status pelas regras corretas, sem gravar (mesmo com AUTH_INATIVIDADE_IGNORADA)", async () => {
    const s = await login(server, "auth_bug_user");
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: s.sessionId } })).activeBugs).toContain(
      "AUTH_INATIVIDADE_IGNORADA",
    );
    await prisma.testSession.update({
      where: { id: s.sessionId },
      data: { authClockOffsetSeconds: 31 * 60 },
    });
    let r = await lista({ usuario: "auth_bug_user" });
    expect(r.body.itens[0]).toMatchObject({ id: s.sessionId, status: "encerrada", motivo: "inatividade" });
    expect((await detalhe(s.sessionId)).body).toMatchObject({ status: "encerrada", motivo: "inatividade" });
    const row = await prisma.testSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect(row.revokedAt).toBeNull();
    expect(row.revokeReason).toBeNull();

    await prisma.testSession.update({
      where: { id: s.sessionId },
      data: { authClockOffsetSeconds: 3 * 3600 },
    });
    r = await lista({ usuario: "auth_bug_user" });
    expect(r.body.itens[0]).toMatchObject({ status: "encerrada", motivo: "duracao_maxima" });
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: s.sessionId } })).revokedAt).toBeNull();
  });

  it("o logout de verdade → encerrada/logout", async () => {
    const qa = await login(server, "qa_user");
    expect((await lista()).body.itens[0]).toMatchObject({ status: "ativa", motivo: null });
    const out = await request(server).post("/api/auth/logout").set(auth(qa));
    expect(out.status, out.text).toBe(204);
    expect((await lista()).body.itens[0]).toMatchObject({
      id: qa.sessionId,
      status: "encerrada",
      motivo: "logout",
    });
  });

  it("detalhe do chaos_user com cat-0005: catálogo e carrinho exercitados, o resto não", async () => {
    const c = await login(server, "chaos_user", { seed: "cat-0005" });
    await request(server).get("/api/games").set(auth(c));
    await request(server).get(`/api/games/${JOGO}`).set(auth(c));
    await request(server).post("/api/cart/items").set(auth(c)).send({ jogo_id: JOGO });

    const r = await detalhe(c.sessionId);
    expect(r.status, r.text).toBe(200);
    const row = await prisma.testSession.findUniqueOrThrow({ where: { id: c.sessionId } });
    expect(r.body).toMatchObject({
      id: c.sessionId,
      usuario: "chaos_user",
      seed: "cat-0005",
      bugs: row.activeBugs.length,
      tipo_usuario: "chaos",
      deslocamento_segundos: 0,
      deslocamento_login_segundos: 0,
      bugs_conta: [],
      eventos: [],
      reproduzir: "Entre como `chaos_user` com a seed `cat-0005`.",
    });
    const bugs = r.body.bugs_sessao as Bug[];
    expect(bugs.map((b) => b.codigo)).toEqual(row.activeBugs);
    const def = CATALOG.get(bugs[0]!.codigo)!;
    expect(r.body.bugs_sessao[0]).toEqual({
      codigo: def.code,
      area: def.area,
      tipo: def.type,
      severidade: def.severity,
      descricao: def.description,
      sintoma: def.symptom,
      frontend: def.frontend,
      area_exercitada: ["autenticacao", "catalogo", "checkout"].includes(def.area),
    });
    expect(bugs.some((b) => b.area === "catalogo")).toBe(true);
    for (const b of bugs) {
      if (b.area === "catalogo" || b.area === "checkout") expect(b.area_exercitada, b.codigo).toBe(true);
      else if (b.area !== "autenticacao") expect(b.area_exercitada, b.codigo).toBe(false);
    }
    expect((r.body.areas as { area: string }[]).map((a) => a.area)).toEqual([
      "autenticacao",
      "catalogo",
      "checkout",
    ]);
    for (const a of r.body.areas as { primeira_vez: string }[])
      expect(Date.parse(a.primeira_vez)).not.toBeNaN();
  });

  it("relógio e reset: deslocamento e eventos em ordem, com hora real e relógio da sessão", async () => {
    const qa = await login(server, "qa_user");
    const adv = await request(server)
      .post("/api/test/clock/advance")
      .set(auth(qa))
      .send({ dias: 3, horas: 2 });
    expect(adv.status, adv.text).toBe(200);
    const reset = await request(server).post("/api/test/reset").set(auth(qa));
    expect(reset.status, reset.text).toBe(200);

    const r = await detalhe(qa.sessionId);
    expect(r.body.deslocamento_segundos).toBe(266400);
    expect(r.body.deslocamento_login_segundos).toBe(0);
    const eventos = r.body.eventos as {
      tipo: string;
      real_em: string;
      relogio_sessao_em: string;
      dados: object;
    }[];
    expect(eventos.map((e) => e.tipo)).toEqual(["clock_advance", "sandbox_reset"]);
    expect(eventos[0]!.dados).toMatchObject({ segundos: 266400, afeta_login: false });
    for (const e of eventos) {
      expect(e.real_em).not.toBe(e.relogio_sessao_em);
      expect(Date.parse(e.relogio_sessao_em) - Date.parse(e.real_em)).toBe(266400_000);
    }
  });

  it("incidente por comando aparece com a origem", async () => {
    const qa = await login(server, "qa_user");
    const inc = await request(server)
      .post("/api/test/incident")
      .set(auth(qa))
      .send({ tipo: "lentidao", segundos: 5 });
    expect(inc.status, inc.text).toBe(201);
    const r = await detalhe(qa.sessionId);
    expect(r.body.incidentes).toHaveLength(1);
    expect(r.body.incidentes[0]).toEqual({
      tipo: "lentidao",
      origem: "comando",
      inicio: inc.body.inicio,
      fim: inc.body.fim,
      status: inc.body.status,
    });
  });

  it("conta do cadastro @auth-bug.test: bugs da conta e da sessão, e o filtro pelo e-mail", async () => {
    const email = "bug@auth-bug.test";
    const reg = await request(server)
      .post("/api/auth/register")
      .set("Origin", "http://127.0.0.1:8180")
      .send({ nome: "Ana Teste", email, senha: "segredo123" });
    expect(reg.status, reg.text).toBe(201);
    const [msg] = (await request(server).get("/api/inbox").query({ to: email })).body as { codigo: string }[];
    expect(
      (await request(server).post("/api/auth/confirm").send({ email, codigo: msg!.codigo })).status,
    ).toBe(200);
    const s = await login(server, email, { senha: "segredo123" });

    const r = await detalhe(s.sessionId);
    expect(r.status, r.text).toBe(200);
    expect(r.body.tipo_usuario).toBe("conta");
    expect((r.body.bugs_conta as Bug[]).map((b) => b.codigo).sort()).toEqual(
      CATALOG.all()
        .filter((b) => b.scope === "conta")
        .map((b) => b.code)
        .sort(),
    );
    expect((r.body.bugs_conta as Bug[]).length).toBe(2);
    expect((r.body.bugs_sessao as Bug[]).map((b) => b.codigo)).toEqual(PACOTE_AUTH);
    for (const b of r.body.bugs_conta as Bug[]) expect(b.area_exercitada).toBe(true); // o login marca autenticação
    expect(r.body.reproduzir).toBe(
      "Entre com a conta `bug@auth-bug.test`. Contas do domínio `@auth-bug.test` recebem os bugs de " +
        "autenticação; não há seed.",
    );
    expect(ids(await lista({ usuario: email }))).toEqual([s.sessionId]);
  });

  it("critério do §8: pacote próprio → usuário → login → o detalhe mostra os bugs, e eles agem", async () => {
    const pack = await request(server)
      .post("/api/admin/packs")
      .set("Cookie", cookie)
      .send({ nome: "pacote_8", bugs: ["CHK_TOTAL_CENTAVO", "CAT_TOTAL_ERRADO"] });
    expect(pack.status, pack.text).toBe(201);
    const user = await request(server)
      .post("/api/admin/users")
      .set("Cookie", cookie)
      .send({ usuario: "cenario_8", pacote: "pacote_8" });
    expect(user.status, user.text).toBe(201);
    const s = await login(server, "cenario_8");
    const qa = await login(server, "qa_user");

    const r = await detalhe(s.sessionId);
    expect(r.body.tipo_usuario).toBe("proprio");
    expect((r.body.bugs_sessao as Bug[]).map((b) => b.codigo).sort()).toEqual([
      "CAT_TOTAL_ERRADO",
      "CHK_TOTAL_CENTAVO",
    ]);
    expect(r.body.reproduzir).toContain("Entre como `cenario_8`.");

    const comBug = await request(server).get("/api/games").set(auth(s));
    const referencia = await request(server).get("/api/games").set(auth(qa));
    expect(comBug.status).toBe(200);
    expect(referencia.status).toBe(200);
    expect(comBug.body.total).not.toBe(referencia.body.total);
  });

  it("sessão inexistente ou id que não é UUID → 404; sem o cookie do admin → 401", async () => {
    for (const id of [randomUUID(), "abc"]) {
      const r = await detalhe(id);
      expect(r.status, id).toBe(404);
      expect(r.body.detail).toBe("Sessão não encontrada.");
    }
    const qa = await login(server, "qa_user");
    for (const path of ["/api/admin/sessions", `/api/admin/sessions/${qa.sessionId}`]) {
      const r = await request(server).get(path);
      expect(r.status, path).toBe(401);
      expect(r.body.detail).toBe("Faça login como admin.");
      expect((await request(server).get(path).set(auth(qa))).status, path).toBe(401);
    }
  });

  it("ler no admin não muda o last_seen_at nem o revoked_at da sessão", async () => {
    const qa = await login(server, "qa_user");
    await prisma.testSession.update({
      where: { id: qa.sessionId },
      data: { authClockOffsetSeconds: 31 * 60 },
    });
    const antes = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect((await lista()).status).toBe(200);
    expect((await detalhe(qa.sessionId)).status).toBe(200);
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(depois.lastSeenAt).toEqual(antes.lastSeenAt);
    expect(depois.lastActivityAt).toEqual(antes.lastActivityAt);
    expect(depois.revokedAt).toBeNull();
  });
});
