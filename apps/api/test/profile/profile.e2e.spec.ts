import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const NOME = "O nome de exibição precisa ter de 2 a 40 caracteres.";
const PADRAO = { ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false };

describe("perfil e preferências", () => {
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

  const entrar = async (usuario = "qa_user", logado?: Awaited<ReturnType<typeof login>>) => {
    const l = logado ?? (await login(server, usuario));
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${l.accessToken}`);
    return {
      ...l,
      get: () => auth(request(server).get("/api/profile")),
      patch: (body: object) => auth(request(server).patch("/api/profile")).send(body),
      games: (q = "") => auth(request(server).get(`/api/games${q}`)),
      home: () => auth(request(server).get("/api/home")),
      me: () => auth(request(server).get("/api/auth/me")),
      reset: () => auth(request(server).post("/api/test/reset")),
    };
  };

  it("estado inicial do qa_user", async () => {
    const c = await entrar();
    const r = await c.get();
    expect(r.status).toBe(200);
    const sessao = await prisma.testSession.findUniqueOrThrow({ where: { id: c.sessionId } });
    expect(r.body).toEqual({
      usuario: "qa_user",
      email: null,
      nome_exibicao: "qa_user",
      bio: "",
      tem_avatar: false,
      membro_desde: sessao.startedAt.toISOString(),
      preferencias: PADRAO,
      contagem: { biblioteca: 3, lista_desejos: 0, pedidos: 3 },
    });
  });

  it("sem login → 401", async () => {
    expect((await request(server).get("/api/profile")).status).toBe(401);
    expect((await request(server).patch("/api/profile").send({})).status).toBe(401);
  });

  it("dois PATCH parciais simultâneos gravam os dois (com e sem linha gravada)", async () => {
    const c = await entrar();
    for (let i = 0; i < 15; i++) {
      await c.reset();
      const [a, b] = await Promise.all([
        c.patch({ preferencias: { avisos: false } }),
        c.patch({ preferencias: { esconder_18: true } }),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect((await c.get()).body.preferencias).toEqual({ ...PADRAO, avisos: false, esconder_18: true });
    }
  });

  it("PATCH com um reset no meio da gravação (a linha some entre criar e atualizar): 200, nunca 500", async () => {
    const c = await entrar();
    const original = prisma.sessionProfile.createMany.bind(prisma.sessionProfile);
    // O reset apaga a linha logo depois de ela nascer (a corrida reproduzida sem depender do tempo).
    const espiao = vi.spyOn(prisma.sessionProfile, "createMany").mockImplementation((async (
      args: Parameters<typeof original>[0],
    ) => {
      const r = await original(args);
      await prisma.sessionProfile.deleteMany({ where: { sessionId: c.sessionId } });
      return r;
    }) as unknown as typeof original);
    try {
      const p = await c.patch({ bio: "depois do reset" });
      expect(p.status, p.text).toBe(200);
      expect(p.body.bio).toBe("depois do reset");
    } finally {
      espiao.mockRestore();
    }
  });

  it("PATCH grava nome (sem espaços nas pontas) e bio", async () => {
    const c = await entrar();
    const r = await c.patch({ nome_exibicao: "  Ana QA  ", bio: "Testo tudo." });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ nome_exibicao: "Ana QA", bio: "Testo tudo." });
    expect((await c.get()).body).toMatchObject({ nome_exibicao: "Ana QA", bio: "Testo tudo." });
  });

  it.each(["A", "   "])("nome %j → 422 no campo nome_exibicao", async (nome) => {
    const c = await entrar();
    const r = await c.patch({ nome_exibicao: nome });
    expect(r.status).toBe(422);
    expect(r.body.errors).toEqual([{ campo: "nome_exibicao", mensagem: NOME }]);
    expect((await c.get()).body.nome_exibicao).toBe("qa_user");
  });

  it("nome com 41 e bio com 161 → 422", async () => {
    const c = await entrar();
    const a = await c.patch({ nome_exibicao: "a".repeat(41) });
    expect(a.status).toBe(422);
    expect(a.body.errors[0]).toEqual({ campo: "nome_exibicao", mensagem: NOME });
    const b = await c.patch({ bio: "b".repeat(161) });
    expect(b.status).toBe(422);
    expect(b.body.errors[0]).toEqual({ campo: "bio", mensagem: "A bio pode ter no máximo 160 caracteres." });
  });

  it("preferência não booleana → 422 em preferencias.<chave>", async () => {
    const c = await entrar();
    const r = await c.patch({ preferencias: { avisos: "sim" } });
    expect(r.status).toBe(422);
    expect(r.body.errors[0]).toEqual({
      campo: "preferencias.avisos",
      mensagem: "A preferência precisa ser true ou false.",
    });
  });

  it("preferencias que não é objeto → 422 com mensagem em pt-BR", async () => {
    const c = await entrar();
    const r = await c.patch({ preferencias: "x" });
    expect(r.status).toBe(422);
    expect(r.body.errors).toEqual([
      {
        campo: "preferencias",
        mensagem: "As preferências precisam ser um objeto com valores true ou false.",
      },
    ]);
  });

  it("preferência parcial muda só ela", async () => {
    const c = await entrar();
    const r = await c.patch({ preferencias: { ofertas_email: true } });
    expect(r.status).toBe(200);
    expect(r.body.preferencias).toEqual({ ...PADRAO, ofertas_email: true });
    expect((await c.get()).body.preferencias).toEqual({ ...PADRAO, ofertas_email: true });
  });

  it("esconder_18 tira os jogos 18 da listagem, da busca e da home; o detalhe abre; outra sessão não muda", async () => {
    const c = await entrar();
    const outra = await entrar();
    expect((await c.games("?tamanho=48")).body.total).toBe(40);
    await c.patch({ preferencias: { esconder_18: true } });

    const lista = await c.games("?tamanho=48");
    expect(lista.body.total).toBe(35);
    expect(lista.body.itens).toHaveLength(35);
    const itens = lista.body.itens as { classificacao: string }[];
    expect(itens.some((j) => j.classificacao === "18")).toBe(false);
    const busca = await c.games("?busca=noite");
    const slugs = (busca.body.itens as { slug: string }[]).map((j) => j.slug);
    expect(slugs).not.toContain("noite-sem-lua");

    const home = (await c.home()).body as Record<string, { classificacao: string }[]>;
    for (const secao of ["destaques", "em_promocao", "mais_bem_avaliados"]) {
      expect(home[secao]!.some((j) => j.classificacao === "18")).toBe(false);
    }
    expect(home["mais_bem_avaliados"]).toHaveLength(6);

    const det = await request(server)
      .get("/api/games/noite-sem-lua")
      .set("Authorization", `Bearer ${c.accessToken}`);
    expect(det.status).toBe(200);
    expect((await outra.games("?tamanho=48")).body.total).toBe(40);
  });

  it("/api/auth/me traz nome_exibicao e tem_avatar", async () => {
    const c = await entrar();
    expect((await c.me()).body.usuario).toMatchObject({ nome_exibicao: "qa_user", tem_avatar: false });
    await c.patch({ nome_exibicao: "Ana QA" });
    expect((await c.me()).body.usuario).toMatchObject({
      login: "qa_user",
      nome: "qa_user",
      nome_exibicao: "Ana QA",
      tem_avatar: false,
    });
  });

  it("conta do cadastro: nome cortado nos 40 primeiros, usuario null, e-mail, 0 pedidos", async () => {
    const nome = "Maria ".repeat(10).trim();
    expect(nome.length).toBe(59);
    await prisma.account.create({
      data: {
        email: "perfil@exemplo.test",
        name: nome,
        passwordHash: await hashPassword("segredo123"),
        status: "ativa",
        activeBugs: [],
      },
    });
    const l = await login(server, "perfil@exemplo.test", { senha: "segredo123" });
    const c = await entrar("perfil@exemplo.test", l);
    const r = await c.get();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      usuario: null,
      email: "perfil@exemplo.test",
      nome_exibicao: nome.slice(0, 40).trim(),
      contagem: { biblioteca: 0, lista_desejos: 0, pedidos: 0 },
    });
    expect((await c.me()).body.usuario.nome_exibicao).toBe(nome.slice(0, 40).trim());
  });

  it("reset volta o perfil aos padrões", async () => {
    const c = await entrar();
    await c.patch({ nome_exibicao: "Ana QA", bio: "x", preferencias: { esconder_18: true, avisos: false } });
    expect((await c.reset()).status).toBe(200);
    const r = await c.get();
    expect(r.body).toMatchObject({ nome_exibicao: "qa_user", bio: "", preferencias: PADRAO });
    expect((await c.games("?tamanho=48")).body.total).toBe(40);
  });
});
