import type { INestApplication } from "@nestjs/common";
import { type WishlistItem, wishlistItemSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const PISTA = 11; // pista-neon, R$ 59,90, promoção R$ 39,90
const ESTRELA = 2; // estrela-de-ferro, R$ 100,00
const NOITE = 20; // noite-sem-lua, alugado no início
const TORRES = 23; // torres-de-cristal, biblioteca inicial
const ARENA = 17; // arena-de-gelo, biblioteca inicial

describe("lista de desejos (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const get = () => auth(request(server).get("/api/wishlist"));
  const add = (jogo_id: unknown) => auth(request(server).post("/api/wishlist")).send({ jogo_id });
  const remove = (id: number | string) => auth(request(server).delete(`/api/wishlist/${id}`));
  const reorder = (jogo_ids: unknown) => auth(request(server).put("/api/wishlist/order")).send({ jogo_ids });
  const ids = (r: request.Response) => (r.body as WishlistItem[]).map((i) => i.jogo_id);
  const posicoes = (r: request.Response) => (r.body as WishlistItem[]).map((i) => i.posicao);

  const problema = (r: request.Response, status: number, detail: string) => {
    expect(r.status, r.text).toBe(status);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body.detail).toBe(detail);
  };
  const campo = (r: request.Response, nome: string, mensagem: string) => {
    problema(r, 422, "Os dados enviados são inválidos.");
    expect(r.body.errors).toContainEqual({ campo: nome, mensagem });
  };
  /** Os 30 primeiros jogos que não estão na biblioteca inicial. */
  const trinta = Array.from({ length: 40 }, (_, i) => i + 1)
    .filter((i) => i !== TORRES && i !== ARENA)
    .slice(0, 30);

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    token = (await login(server, "qa_user")).accessToken;
  });

  it("começa vazia; os itens entram no fim, com preço vigente e original", async () => {
    const vazia = await get();
    expect(vazia.status).toBe(200);
    expect(vazia.body).toEqual([]);

    const a = await add(PISTA);
    expect(a.status, a.text).toBe(201);
    expect(wishlistItemSchema.safeParse(a.body).success).toBe(true);
    expect(a.body).toMatchObject({
      jogo_id: PISTA,
      slug: "pista-neon",
      posicao: 1,
      preco: 39.9,
      preco_original: 59.9,
      em_promocao: true,
    });
    expect(a.body).not.toHaveProperty("capa");
    const b = await add(ESTRELA);
    expect(b.status).toBe(201);
    expect(b.body).toMatchObject({ posicao: 2, preco: 100, preco_original: null, em_promocao: false });
    // Aluguel não impede.
    expect((await add(NOITE)).status).toBe(201);
    const l = await get();
    expect(ids(l)).toEqual([PISTA, ESTRELA, NOITE]);
    expect(posicoes(l)).toEqual([1, 2, 3]);
  });

  it("a promoção acaba com o relógio: preço cheio e sem preço original", async () => {
    await add(PISTA);
    await auth(request(server).post("/api/test/clock/advance")).send({ minutos: 6 * 1440 });
    const l = await get();
    expect(l.body[0]).toMatchObject({ preco: 59.9, preco_original: null, em_promocao: false });
  });

  it("erros de adição", async () => {
    problema(await add(TORRES), 409, "Você já tem este jogo.");
    await add(PISTA);
    problema(await add(PISTA), 409, "Este jogo já está na sua lista de desejos.");
    problema(await add(999), 404, "Jogo não encontrado.");
    campo(await add("x"), "jogo_id", "jogo_id precisa ser um número inteiro");
    campo(await auth(request(server).post("/api/wishlist")).send({}), "jogo_id", "jogo_id é obrigatório");
    expect(ids(await get())).toEqual([PISTA]);
  });

  it("30 jogos e o 31º → 409 de lista cheia", async () => {
    for (const id of trinta) expect((await add(id)).status, String(id)).toBe(201);
    problema(await add(40), 409, "Sua lista de desejos está cheia (30 jogos).");
    expect((await get()).body).toHaveLength(30);
  });

  it("reordenar, e as listas que não batem → 422", async () => {
    for (const id of [PISTA, ESTRELA, NOITE]) await add(id);
    const r = await reorder([NOITE, ESTRELA, PISTA]);
    expect(r.status, r.text).toBe(200);
    expect(ids(r)).toEqual([NOITE, ESTRELA, PISTA]);
    expect(posicoes(r)).toEqual([1, 2, 3]);
    expect(ids(await get())).toEqual([NOITE, ESTRELA, PISTA]);

    const msg = "A lista enviada não corresponde à sua lista de desejos.";
    campo(await reorder([NOITE, ESTRELA]), "jogo_ids", msg);
    campo(await reorder([NOITE, ESTRELA, PISTA, 3]), "jogo_ids", msg);
    campo(await reorder([NOITE, ESTRELA, ESTRELA]), "jogo_ids", msg);
    campo(await reorder([NOITE, ESTRELA, 3]), "jogo_ids", msg);
    expect((await reorder("x")).status).toBe(422);
    expect(ids(await get())).toEqual([NOITE, ESTRELA, PISTA]);
  });

  it("remover renumera; de novo → 404; id inválido → 422", async () => {
    for (const id of [PISTA, ESTRELA, NOITE]) await add(id);
    const d = await remove(PISTA);
    expect(d.status).toBe(204);
    const l = await get();
    expect(ids(l)).toEqual([ESTRELA, NOITE]);
    expect(posicoes(l)).toEqual([1, 2]);
    problema(await remove(PISTA), 404, "Este jogo não está na sua lista de desejos.");
    campo(await remove("x"), "jogo_id", "jogo_id precisa ser um número inteiro");
    // O item novo vai para o fim, depois de renumerar.
    expect((await add(PISTA)).body.posicao).toBe(3);
  });

  it("detalhe do jogo: na_lista_desejos", async () => {
    const detalhe = async (id: number) =>
      ((await auth(request(server).get(`/api/games/${id}`))).body as { na_lista_desejos: boolean })
        .na_lista_desejos;
    expect(await detalhe(PISTA)).toBe(false);
    await add(PISTA);
    expect(await detalhe(PISTA)).toBe(true);
    expect(await detalhe(ESTRELA)).toBe(false);
    expect((await request(server).get(`/api/games/${PISTA}`)).body.na_lista_desejos).toBe(false);
    await remove(PISTA);
    expect(await detalhe(PISTA)).toBe(false);
  });

  it("reset esvazia a lista e as adições", async () => {
    await add(PISTA);
    await add(ESTRELA);
    expect((await auth(request(server).post("/api/test/reset"))).status).toBe(200);
    expect((await get()).body).toEqual([]);
    const sessao = (await prisma.testSession.findFirstOrThrow()).id;
    expect(await prisma.wishlistAddition.count({ where: { sessionId: sessao } })).toBe(0);
  });

  it("Foco 1: dois POST simultâneos do mesmo jogo → um 201 e um 409", async () => {
    const rs = await Promise.all([add(PISTA), add(PISTA)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    problema(
      rs.find((r) => r.status === 409)!,
      409,
      "Este jogo já está na sua lista de desejos.",
    );
    expect(ids(await get())).toEqual([PISTA]);
  });

  it("Foco 1: com 29 itens, dois jogos diferentes ao mesmo tempo → um 201 e um 409 de lista cheia", async () => {
    for (const id of trinta.slice(0, 29)) await add(id);
    const [x, y] = [trinta[29]!, 40];
    const rs = await Promise.all([add(x), add(y)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    problema(
      rs.find((r) => r.status === 409)!,
      409,
      "Sua lista de desejos está cheia (30 jogos).",
    );
    expect((await get()).body).toHaveLength(30);
  });

  it("sem login → 401", async () => {
    for (const r of [
      await request(server).get("/api/wishlist"),
      await request(server).post("/api/wishlist").send({ jogo_id: 1 }),
      await request(server).delete("/api/wishlist/1"),
      await request(server).put("/api/wishlist/order").send({ jogo_ids: [] }),
    ]) {
      expect(r.status).toBe(401);
    }
  });
});
