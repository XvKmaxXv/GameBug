import type { INestApplication } from "@nestjs/common";
import { type GameDetail, gameDetailSchema, gamesPageSchema, homeSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { type LoggedIn, login } from "../helpers/login";

type Item = {
  slug: string;
  nome: string;
  preco: number;
  preco_promocional: number | null;
  em_promocao: boolean;
  nota: number | null;
};
const cmpNome = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" });

describe("API do catálogo", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let qa: LoggedIn;

  const get = (path: string, query: Record<string, unknown> = {}, token?: string) => {
    const r = request(server).get(path).query(query);
    return token ? r.set("Authorization", `Bearer ${token}`) : r;
  };
  const todos = async (query: Record<string, unknown> = {}, token?: string) =>
    (await get("/api/games", { tamanho: 48, ...query }, token)).body.itens as Item[];

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(app.get(PrismaService));
    qa = await login(server, "qa_user");
  });

  it("padrão: 12 itens, total 40, total_paginas 4, destaques primeiro por nome", async () => {
    const r = await get("/api/games");
    expect(r.status).toBe(200);
    expect(gamesPageSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toMatchObject({ pagina: 1, tamanho: 12, total: 40, total_paginas: 4 });
    expect((r.body.itens as Item[]).slice(0, 5).map((i) => i.slug)).toEqual([
      "cavaleiros-da-aurora",
      "fronteira-carmesim",
      "jardim-das-runas",
      "legiao-das-mares",
      "vale-dos-ecos",
    ]);
    const resto = (r.body.itens as Item[]).slice(5).map((i) => i.nome);
    expect([...resto].sort(cmpNome)).toEqual(resto);
  });

  it("busca sem acento, sem diferenciar maiúsculas, com espaços nas pontas", async () => {
    for (const busca of ["cronicas", "CRÔNICAS", "  crônicas  "]) {
      expect(
        (await todos({ busca })).map((i) => i.slug),
        busca,
      ).toContain("cronicas-de-ambar");
    }
    expect(await todos({ busca: "   " })).toHaveLength(40);
  });

  it("busca no nome ou na descrição, sem casar a fronteira entre os dois; espaços seguidos contam como um", async () => {
    expect(await todos({ busca: "aurora uma" })).toEqual([]);
    for (const busca of ["cavaleiros da aurora", "cavaleiros  da   aurora", "uma ordem  de cavaleiros"]) {
      expect(
        (await todos({ busca })).map((i) => i.slug),
        busca,
      ).toContain("cavaleiros-da-aurora");
    }
  });

  it("relevância com busca: nome antes de descrição", async () => {
    const itens = await todos({ busca: "farol" });
    expect(itens[0]!.slug).toBe("ultimo-farol");
  });

  it("gênero repetido não duplica; dois gêneros = qualquer um", async () => {
    const acao = await todos({ genero: "acao" });
    const repetido = await todos({ genero: ["acao", "acao"] });
    expect(repetido.map((i) => i.slug)).toEqual(acao.map((i) => i.slug));
    const terror = await todos({ genero: "terror" });
    const ambos = await todos({ genero: ["acao", "terror"] });
    const uniao = new Set([...acao, ...terror].map((i) => i.slug));
    expect(new Set(ambos.map((i) => i.slug))).toEqual(uniao);
    expect(ambos.length).toBe(uniao.size);
  });

  it("plataforma", async () => {
    const celular = await todos({ plataforma: "celular" });
    expect(celular.length).toBeGreaterThan(0);
    expect(celular.length).toBeLessThan(40);
    expect(celular.map((i) => i.slug)).toContain("quebra-cuca-estelar");
  });

  it("preco_max=100 inclui os de exatamente 100; 100.5 é aceito", async () => {
    const slugs = (await todos({ preco_max: 100 }, qa.accessToken)).map((i) => i.slug);
    for (const s of ["estrela-de-ferro", "rally-das-dunas", "copa-das-nuvens", "senhores-do-vento"])
      expect(slugs).toContain(s);
    expect((await get("/api/games", { preco_max: 100.5 })).status).toBe(200);
  });

  it("preco_max vazio é o mesmo que sem filtro", async () => {
    const r = await get("/api/games", { preco_max: "" });
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(40);
  });

  it("promoção entra no preço vigente, no filtro e na ordem por menor_preco", async () => {
    const itens = await todos({ ordem: "menor_preco" }, qa.accessToken);
    const vig = (i: Item) => (i.em_promocao ? i.preco_promocional! : i.preco);
    for (let k = 1; k < itens.length; k++) {
      expect(vig(itens[k - 1]!)).toBeLessThanOrEqual(vig(itens[k]!));
      if (vig(itens[k - 1]!) === vig(itens[k]!))
        expect(cmpNome(itens[k - 1]!.nome, itens[k]!.nome)).toBeLessThanOrEqual(0);
    }
    const cav = itens.find((i) => i.slug === "cavaleiros-da-aurora")!;
    expect(cav).toMatchObject({ preco: 149.9, preco_promocional: 99.9, em_promocao: true });
    expect((await todos({ preco_max: 99.9 }, qa.accessToken)).map((i) => i.slug)).toContain(
      "cavaleiros-da-aurora",
    );
  });

  it("maior_preco, nome e lançamento em ordem", async () => {
    const maior = await todos({ ordem: "maior_preco" });
    expect(maior[0]!.slug).toBe("lenda-do-lobo-branco");
    const nomes = (await todos({ ordem: "nome" })).map((i) => i.nome);
    expect([...nomes].sort(cmpNome)).toEqual(nomes);
    const lanc = (await get("/api/games", { ordem: "lancamento", tamanho: 2 })).body.itens as Item[];
    expect(lanc[0]!.slug).toBe("lenda-do-lobo-branco");
  });

  it("nota desc, com desempate por nome A→Z", async () => {
    const itens = await todos({ ordem: "nota" });
    for (let k = 1; k < itens.length; k++) {
      const a = itens[k - 1]!;
      const b = itens[k]!;
      expect(a.nota!).toBeGreaterThanOrEqual(b.nota!);
      if (a.nota === b.nota) expect(cmpNome(a.nome, b.nome)).toBeLessThan(0);
    }
  });

  it("página além da última → itens []", async () => {
    const r = await get("/api/games", { pagina: 5 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ itens: [], total: 40, total_paginas: 4 });
  });

  it.each([
    [{ genero: "ACAO" }],
    [{ genero: "nao-existe" }],
    [{ plataforma: "nave" }],
    [{ preco_max: 301 }],
    [{ preco_max: -1 }],
    [{ tamanho: 0 }],
    [{ tamanho: 49 }],
    [{ pagina: 0 }],
    [{ pagina: "abc" }],
    [{ ordem: "popularidade" }],
    [{ busca: "x".repeat(81) }],
  ])("parâmetro inválido %o → 422", async (query) => {
    const r = await get("/api/games", query);
    expect(r.status).toBe(422);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
  });

  it("detalhe por id e por slug; inexistente → 404", async () => {
    const porId = await get("/api/games/2");
    const porSlug = await get("/api/games/estrela-de-ferro");
    expect(porId.status).toBe(200);
    expect(gameDetailSchema.safeParse(porId.body).success).toBe(true);
    expect(porSlug.body).toEqual(porId.body);
    expect(porId.body).toMatchObject({ slug: "estrela-de-ferro", preco: 100, aluguel: expect.any(Object) });
    for (const id of ["999", "nao-existe", "0"]) {
      const r = await get(`/api/games/${id}`);
      expect(r.status).toBe(404);
      expect(r.body.detail).toBe("Jogo não encontrado.");
    }
  });

  it("promoção: com relógio em início + dias exatos já acabou; 1 min antes ainda vale", async () => {
    const det = async () =>
      (await get("/api/games/cavaleiros-da-aurora", {}, qa.accessToken)).body as GameDetail;
    const antes = await det();
    expect(antes.em_promocao).toBe(true);
    const s = await app.get(PrismaService).testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(Date.parse(antes.promocao_termina_em ?? "")).toBe(s.startedAt.getTime() + 3 * 86400_000);
    const avancar = (minutos: number) =>
      request(server)
        .post("/api/test/clock/advance")
        .set("Authorization", `Bearer ${qa.accessToken}`)
        .send({ minutos });
    await avancar(3 * 1440 - 1);
    expect((await det()).em_promocao).toBe(true);
    await avancar(1);
    const depois = await det();
    expect(depois).toMatchObject({ em_promocao: false, promocao_termina_em: null, preco_promocional: 99.9 });
  });

  it("sem login: promoções sempre ativas e promocao_termina_em null", async () => {
    const r = await get("/api/games/cavaleiros-da-aurora");
    expect(r.body).toMatchObject({ em_promocao: true, promocao_termina_em: null });
  });

  it("home: 5 destaques, em_promocao por preço, 6 mais bem avaliados", async () => {
    const r = await get("/api/home");
    expect(r.status).toBe(200);
    expect(homeSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.destaques).toHaveLength(5);
    const promo = r.body.em_promocao as Item[];
    expect(promo).toHaveLength(8);
    for (let k = 1; k < promo.length; k++)
      expect(promo[k - 1]!.preco_promocional!).toBeLessThanOrEqual(promo[k]!.preco_promocional!);
    const top = r.body.mais_bem_avaliados as Item[];
    expect(top).toHaveLength(6);
    expect(top.map((i) => i.slug)).toEqual((await todos({ ordem: "nota" })).slice(0, 6).map((i) => i.slug));
  });

  it("genres e platforms", async () => {
    expect((await get("/api/genres")).body).toHaveLength(8);
    expect((await get("/api/platforms")).body).toEqual([
      { id: "pc", nome: "PC" },
      { id: "console", nome: "Console" },
      { id: "portatil", nome: "Portátil" },
      { id: "celular", nome: "Celular" },
    ]);
  });

  it("genres e platforms: abertas, mas token inválido → 401 como o resto do catálogo", async () => {
    for (const rota of ["/api/genres", "/api/platforms"]) {
      expect((await get(rota)).status).toBe(200);
      expect((await get(rota, {}, qa.accessToken)).status).toBe(200);
      expect((await get(rota, {}, "token-invalido")).status).toBe(401);
    }
  });
});
