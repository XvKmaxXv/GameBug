import type { INestApplication } from "@nestjs/common";
import { type Cart, cartSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

/** Jogos usados (ids fixos do catálogo). */
const VALE = 3; // vale-dos-ecos, R$ 79,90, sem promoção
const NOITE = 20; // noite-sem-lua, R$ 79,90, sem promoção
const PISTA = 11; // pista-neon, R$ 59,90, promoção R$ 39,90 por 5 dias
const CAVALEIROS = 1; // cavaleiros-da-aurora, R$ 149,90, promoção R$ 99,90 por 3 dias
const ESTRELA = 2; // estrela-de-ferro, R$ 100,00, sem promoção
const TORRES = 23; // torres-de-cristal, biblioteca inicial
const ARENA = 17; // arena-de-gelo, biblioteca inicial

describe("carrinho (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;
  let sessionId: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const cart = () => auth(request(server).get("/api/cart"));
  const add = (jogo_id: unknown) => auth(request(server).post("/api/cart/items")).send({ jogo_id });
  const remove = (jogo_id: number | string) => auth(request(server).delete(`/api/cart/items/${jogo_id}`));
  const coupon = (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo });
  const removeCoupon = () => auth(request(server).delete("/api/cart/coupon"));

  const conflito = (r: request.Response, status: number, detail: string) => {
    expect(r.status, r.text).toBe(status);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body.detail).toBe(detail);
  };

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    const qa = await login(server, "qa_user");
    token = qa.accessToken;
    sessionId = qa.sessionId;
  });

  it("carrinho vazio", async () => {
    const r = await cart();
    expect(r.status).toBe(200);
    expect(cartSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toMatchObject({
      itens: [],
      quantidade: 0,
      subtotal: 0,
      cupom: null,
      desconto_cupom: 0,
      total: 0,
      aviso_cupom: null,
    });
    expect(Number.isNaN(Date.parse(r.body.agora))).toBe(false);
  });

  it("adicionar, listar e remover", async () => {
    const a = await add(VALE);
    expect(a.status).toBe(201);
    expect(cartSchema.safeParse(a.body).success).toBe(true);
    const b = await add(PISTA);
    expect(b.status).toBe(201);
    const c = (await cart()).body as Cart;
    expect(c.itens).toEqual([
      {
        jogo_id: VALE,
        slug: "vale-dos-ecos",
        nome: "Vale dos Ecos",
        preco: 79.9,
        preco_promocional: null,
        em_promocao: false,
        preco_vigente: 79.9,
        tipo: "compra",
        dias: null,
        inicio: null,
        ultimo_dia: null,
        renovacao_de: null,
      },
      {
        jogo_id: PISTA,
        slug: "pista-neon",
        nome: "Pista Neon",
        preco: 59.9,
        preco_promocional: 39.9,
        em_promocao: true,
        preco_vigente: 39.9,
        tipo: "compra",
        dias: null,
        inicio: null,
        ultimo_dia: null,
        renovacao_de: null,
      },
    ]);
    expect(c).toMatchObject({ quantidade: 2, subtotal: 119.8, desconto_cupom: 0, total: 119.8 });

    const d = await remove(VALE);
    expect(d.status).toBe(200);
    expect((d.body as Cart).itens.map((i) => i.jogo_id)).toEqual([PISTA]);
    expect(d.body).toMatchObject({ quantidade: 1, subtotal: 39.9, total: 39.9 });
  });

  it("409 repetido, 409 na biblioteca, 404 inexistente, 404 remover fora do carrinho", async () => {
    await add(VALE);
    conflito(await add(VALE), 409, "Este jogo já está no carrinho.");
    conflito(await add(TORRES), 409, "Você já tem este jogo.");
    conflito(await add(ARENA), 409, "Você já tem este jogo.");
    conflito(await add(9999), 404, "Jogo não encontrado.");
    conflito(await remove(NOITE), 404, "Este jogo não está no carrinho.");
    conflito(await remove(9999), 404, "Este jogo não está no carrinho.");
    expect((await cart()).body.quantidade).toBe(1);
  });

  it("422 com jogo_id inválido", async () => {
    expect((await add("abc")).status).toBe(422);
    expect((await auth(request(server).post("/api/cart/items")).send({})).status).toBe(422);
    expect((await remove("abc")).status).toBe(422);
  });

  it("409 no 11º jogo", async () => {
    const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (const id of ids) expect((await add(id)).status).toBe(201);
    conflito(await add(11), 409, "O carrinho aceita no máximo 10 jogos.");
    expect((await cart()).body.quantidade).toBe(10);
  });

  it("jogo num Pix aguardando não entra; Pix vencido não bloqueia", async () => {
    const agora = Date.parse((await cart()).body.agora as string);
    const pedido = (gameId: number, pixExpiraEm: Date, numero: string) =>
      prisma.order.create({
        data: {
          sessionId,
          numero,
          status: "aguardando_pagamento",
          createdAt: new Date(agora),
          subtotalCentavos: 7990,
          descontoCentavos: 0,
          totalCentavos: 7990,
          pagamentoTipo: "pix",
          pixCodigo: "PIX",
          pixExpiraEm,
          compradorNome: "Ana Teste",
          compradorEmail: "ana@exemplo.test",
          items: { create: [{ gameId, precoPagoCentavos: 7990, precoOriginalCentavos: 7990 }] },
        },
      });
    await pedido(VALE, new Date(agora + 30 * 60_000), "GB-0003");
    await pedido(NOITE, new Date(agora - 60_000), "GB-0004");
    conflito(await add(VALE), 409, "Este jogo está num pedido aguardando pagamento.");
    expect((await add(NOITE)).status).toBe(201);
  });

  it("cupons: caixa e espaços, inválido, expirado, troca, remover", async () => {
    await add(VALE);
    const a = await coupon(" bemvindo10 ");
    expect(a.status, a.text).toBe(200);
    expect(a.body).toMatchObject({
      cupom: { codigo: "BEMVINDO10", desconto: 7.99 },
      desconto_cupom: 7.99,
      subtotal: 79.9,
      total: 71.91,
    });
    conflito(await coupon("XPTO"), 422, "Cupom inválido.");
    conflito(await coupon("VERAO2025"), 422, "Este cupom expirou.");
    // O cupom recusado não tira o que estava aplicado.
    expect((await cart()).body.cupom).toEqual({ codigo: "BEMVINDO10", desconto: 7.99 });

    const t = await coupon("UMAVEZ");
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ cupom: { codigo: "UMAVEZ", desconto: 11.99 }, total: 67.91 });

    const r = await removeCoupon();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ cupom: null, desconto_cupom: 0, total: 79.9, aviso_cupom: null });
  });

  it("cupom: só promoções → 422; MENOS20 abaixo do mínimo → 422; UMAVEZ usado → 409; vazio → 409", async () => {
    conflito(await coupon("BEMVINDO10"), 409, "Seu carrinho está vazio.");
    await add(PISTA);
    conflito(await coupon("BEMVINDO10"), 422, "Este cupom não vale para jogos em promoção.");
    await add(VALE);
    conflito(await coupon("MENOS20"), 422, "Este cupom vale para compras a partir de R$ 100,00.");
    await remove(VALE);
    await add(ESTRELA);
    const m = await coupon("menos20");
    expect(m.status).toBe(200);
    expect(m.body).toMatchObject({
      cupom: { codigo: "MENOS20", desconto: 20 },
      subtotal: 139.9,
      total: 119.9,
    });

    const pago = await prisma.order.findFirstOrThrow({ where: { sessionId } });
    await prisma.couponUse.create({ data: { sessionId, codigo: "UMAVEZ", orderId: pago.id } });
    conflito(await coupon("umavez"), 409, "Você já usou este cupom.");
  });

  it("Foco 2: removendo itens até a base sumir, o cupom sai com aviso uma vez", async () => {
    await add(VALE);
    expect((await coupon("BEMVINDO10")).status).toBe(200);
    await add(PISTA);
    await add(NOITE);
    const meio = await remove(NOITE);
    expect(meio.body).toMatchObject({ cupom: { codigo: "BEMVINDO10", desconto: 7.99 }, aviso_cupom: null });
    const r = await remove(VALE);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      cupom: null,
      desconto_cupom: 0,
      total: 39.9,
      aviso_cupom: "Este cupom não vale para jogos em promoção.",
    });
    const depois = await cart();
    expect(depois.body).toMatchObject({ cupom: null, aviso_cupom: null });
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.cartCoupon).toBeNull();
  });

  it("Foco 2: MENOS20 sai quando a base fica abaixo do mínimo", async () => {
    await add(ESTRELA);
    await add(VALE);
    await coupon("MENOS20");
    const r = await remove(ESTRELA);
    expect(r.body).toMatchObject({
      cupom: null,
      total: 79.9,
      aviso_cupom: "Este cupom vale para compras a partir de R$ 100,00.",
    });
    expect((await cart()).body).toMatchObject({ cupom: null, aviso_cupom: null });
  });

  it("esvaziar o carrinho tira o cupom, com aviso uma vez", async () => {
    await add(VALE);
    await coupon("BEMVINDO10");
    const r = await remove(VALE);
    expect(r.body).toMatchObject({ cupom: null, aviso_cupom: "Seu carrinho está vazio." });
    await add(VALE);
    expect((await cart()).body).toMatchObject({ cupom: null, aviso_cupom: null });
  });

  it("Foco 2: depois do fim da promoção, preco_vigente e total mudam", async () => {
    await add(CAVALEIROS);
    await add(VALE);
    await coupon("BEMVINDO10");
    const antes = (await cart()).body as Cart;
    expect(antes.itens[0]).toMatchObject({ em_promocao: true, preco_vigente: 99.9, preco_promocional: 99.9 });
    expect(antes).toMatchObject({ subtotal: 179.8, desconto_cupom: 7.99, total: 171.81 });

    await auth(request(server).post("/api/test/clock/advance")).send({ minutos: 3 * 1440 });
    const depois = (await cart()).body as Cart;
    expect(depois.itens[0]).toMatchObject({ em_promocao: false, preco_vigente: 149.9 });
    // A base do cupom passa a incluir o item que saiu da promoção.
    expect(depois).toMatchObject({ subtotal: 229.8, desconto_cupom: 22.98, total: 206.82 });
    expect(Date.parse(depois.agora) - Date.parse(antes.agora)).toBeGreaterThanOrEqual(3 * 86_400_000);
  });

  it("detalhe do jogo: na_biblioteca", async () => {
    const det = (slug: string, t?: string) => {
      const r = request(server).get(`/api/games/${slug}`);
      return t ? r.set("Authorization", `Bearer ${t}`) : r;
    };
    expect((await det("torres-de-cristal", token)).body.na_biblioteca).toBe(true);
    expect((await det("arena-de-gelo", token)).body.na_biblioteca).toBe(true);
    expect((await det("vale-dos-ecos", token)).body.na_biblioteca).toBe(false);
    expect((await det("torres-de-cristal")).body.na_biblioteca).toBe(false);
  });

  it("cupom novo recusado não tira o anterior", async () => {
    await add(VALE);
    expect((await coupon("BEMVINDO10")).status).toBe(200);
    conflito(await coupon("MENOS20"), 422, "Este cupom vale para compras a partir de R$ 100,00.");
    conflito(await coupon("XPTO"), 422, "Cupom inválido.");
    const pago = await prisma.order.findFirstOrThrow({ where: { sessionId } });
    await prisma.couponUse.create({ data: { sessionId, codigo: "UMAVEZ", orderId: pago.id } });
    conflito(await coupon("UMAVEZ"), 409, "Você já usou este cupom.");
    expect((await cart()).body).toMatchObject({
      cupom: { codigo: "BEMVINDO10", desconto: 7.99 },
      aviso_cupom: null,
    });
  });

  it("cupom novo recusado não descarta o aviso do anterior que deixou de valer", async () => {
    await add(CAVALEIROS);
    await add(VALE);
    await coupon("BEMVINDO10");
    await remove(VALE); // tira o cupom, com aviso nessa resposta
    await add(VALE);
    await coupon("BEMVINDO10");
    // O cupom anterior passa a não valer por fora (base some); o novo é recusado: o anterior não some calado.
    await prisma.cartItem.deleteMany({ where: { sessionId, gameId: VALE } });
    conflito(await coupon("MENOS20"), 422, "Este cupom não vale para jogos em promoção.");
    expect((await cart()).body).toMatchObject({
      cupom: null,
      aviso_cupom: "Este cupom não vale para jogos em promoção.",
    });
  });

  it("concorrência: 3 adições com 9 itens → uma 201 e duas 409", async () => {
    for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9]) expect((await add(id)).status).toBe(201);
    const rs = await Promise.all([10, 11, 12].map((id) => add(id)));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    for (const r of rs.filter((x) => x.status === 409)) {
      expect(r.body.detail).toBe("O carrinho aceita no máximo 10 jogos.");
    }
    expect(await prisma.cartItem.count({ where: { sessionId } })).toBe(10);
  });

  it("concorrência: o mesmo jogo 2 vezes ao mesmo tempo → uma 201 e uma 409", async () => {
    const rs = await Promise.all([add(VALE), add(VALE)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(rs.find((r) => r.status === 409)!.body.detail).toBe("Este jogo já está no carrinho.");
    expect(await prisma.cartItem.count({ where: { sessionId } })).toBe(1);
  });

  it("sem login → 401 em todas as rotas", async () => {
    const rs = await Promise.all([
      request(server).get("/api/cart"),
      request(server).post("/api/cart/items").send({ jogo_id: VALE }),
      request(server).delete(`/api/cart/items/${VALE}`),
      request(server).post("/api/cart/coupon").send({ codigo: "BEMVINDO10" }),
      request(server).delete("/api/cart/coupon"),
    ]);
    for (const r of rs) expect(r.status).toBe(401);
  });

  it("o carrinho é da sessão", async () => {
    await add(VALE);
    const outra = await login(server, "qa_user");
    const r = await request(server).get("/api/cart").set("Authorization", `Bearer ${outra.accessToken}`);
    expect(r.body.quantidade).toBe(0);
  });
});
