import type { INestApplication } from "@nestjs/common";
import { type Cart, addDays, brasiliaDay, cartSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const jogo = (slug: string) => GAMES.find((g) => g.slug === slug)!;
const idDe = (slug: string) => GAMES.findIndex((g) => g.slug === slug) + 1;
const reais = (c: number) => c / 100;

const VALE = jogo("vale-dos-ecos"); // sem promoção
const PISTA = jogo("pista-neon"); // promoção de compra: o aluguel cobra o preço cheio de aluguel
const NOITE = jogo("noite-sem-lua"); // aluguel inicial ativo (7 dias, vence em 2 dias)

describe("carrinho com aluguel (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;
  let sessionId: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const cart = () => auth(request(server).get("/api/cart"));
  const alugar = (slug: string, dias: unknown, inicio: unknown) =>
    auth(request(server).post("/api/cart/items")).send({
      jogo_id: idDe(slug),
      tipo: "aluguel",
      dias,
      inicio,
    });
  const patch = (slug: string, body: object) =>
    auth(request(server).patch(`/api/cart/items/${idDe(slug)}`)).send(body);
  const comprar = (slug: string) =>
    auth(request(server).post("/api/cart/items")).send({ jogo_id: idDe(slug) });
  const coupon = (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo });
  const rentals = async () =>
    (await auth(request(server).get("/api/library"))).body.alugados as {
      id: string;
      slug: string;
      ultimo_dia: string;
    }[];
  const renovar = async (slug: string, dias: unknown) => {
    const r = (await rentals()).find((x) => x.slug === slug)!;
    return auth(request(server).post(`/api/rentals/${r.id}/renew`)).send({ dias });
  };
  const hoje = async () => brasiliaDay(new Date((await cart()).body.agora));

  const problema = (r: request.Response, status: number, detail: string) => {
    expect(r.status, r.text).toBe(status);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body.detail).toBe(detail);
  };
  const invalido = (r: request.Response, campo: string, mensagem: string) => {
    expect(r.status, r.text).toBe(422);
    expect(r.body.errors).toEqual([{ campo, mensagem }]);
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

  it("alugar 7 dias com início hoje: preço de 7 dias e último dia = hoje + 6", async () => {
    const d = await hoje();
    const r = await alugar("vale-dos-ecos", 7, d);
    expect(r.status, r.text).toBe(201);
    expect(cartSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.itens).toEqual([
      expect.objectContaining({
        jogo_id: VALE.id,
        tipo: "aluguel",
        dias: 7,
        inicio: d,
        ultimo_dia: addDays(d, 6),
        renovacao_de: null,
        preco_vigente: reais(VALE.aluguelCentavos.d7),
        em_promocao: false,
      }),
    ]);
    expect(r.body.total).toBe(reais(VALE.aluguelCentavos.d7));
  });

  it("aluguel de jogo em promoção cobra o preço de aluguel cheio", async () => {
    const r = await alugar("pista-neon", 3, await hoje());
    expect(r.status, r.text).toBe(201);
    expect(r.body.itens[0]).toMatchObject({
      preco_vigente: reais(PISTA.aluguelCentavos.d3),
      em_promocao: false,
      preco_promocional: null,
    });
  });

  it("mensagens do carrinho", async () => {
    const d = await hoje();
    problema(await alugar("torres-de-cristal", 7, d), 409, "Você já tem este jogo.");
    problema(await alugar("noite-sem-lua", 7, d), 409, "Você já aluga este jogo. Use a renovação.");
    // aluguel expirado não impede um novo aluguel
    expect((await alugar("reino-de-quartzo", 3, d)).status).toBe(201);
    problema(await alugar("reino-de-quartzo", 3, d), 409, "Este jogo já está no carrinho.");
    problema(await comprar("reino-de-quartzo"), 409, "Este jogo já está no carrinho.");
    invalido(await alugar("vale-dos-ecos", 5, d), "dias", "Escolha 3, 7 ou 14 dias.");
    invalido(
      await alugar("vale-dos-ecos", 7, addDays(d, -1)),
      "inicio",
      "A data de início não pode ser no passado.",
    );
    invalido(await alugar("vale-dos-ecos", 7, addDays(d, 31)), "inicio", "Escolha um início em até 30 dias.");
    expect((await alugar("vale-dos-ecos", 7, addDays(d, 30))).status).toBe(201);
    invalido(await alugar("pista-neon", 7, "2026-02-30"), "inicio", "Data inválida.");
    problema(
      await auth(request(server).post("/api/cart/items")).send({
        jogo_id: 99999,
        tipo: "aluguel",
        dias: 3,
        inicio: d,
      }),
      404,
      "Jogo não encontrado.",
    );
  });

  it("Foco 1: às 22:30 de Brasília (01:30Z), o dia de Brasília vale e o anterior não", async () => {
    const alvo = new Date();
    alvo.setUTCHours(1, 30, 0, 0);
    if (alvo.getTime() <= Date.now()) alvo.setUTCDate(alvo.getUTCDate() + 1);
    await prisma.testSession.update({
      where: { id: sessionId },
      data: { clockOffsetSeconds: Math.round((alvo.getTime() - Date.now()) / 1000) },
    });
    const brasilia = brasiliaDay(alvo);
    expect(brasilia).toBe(addDays(alvo.toISOString().slice(0, 10), -1));
    expect((await alugar("vale-dos-ecos", 3, brasilia)).status).toBe(201);
    invalido(
      await alugar("pista-neon", 3, addDays(brasilia, -1)),
      "inicio",
      "A data de início não pode ser no passado.",
    );
  });

  it("PATCH troca dias e início e recalcula o total", async () => {
    const d = await hoje();
    await alugar("vale-dos-ecos", 3, d);
    const r = await patch("vale-dos-ecos", { dias: 14, inicio: addDays(d, 10) });
    expect(r.status, r.text).toBe(200);
    expect(r.body.itens[0]).toMatchObject({
      dias: 14,
      inicio: addDays(d, 10),
      ultimo_dia: addDays(d, 23),
      preco_vigente: reais(VALE.aluguelCentavos.d14),
    });
    expect(r.body.total).toBe(reais(VALE.aluguelCentavos.d14));
    const so = await patch("vale-dos-ecos", { dias: 7 });
    expect(so.body.itens[0]).toMatchObject({ dias: 7, inicio: addDays(d, 10) });
  });

  it("PATCH: erros", async () => {
    const d = await hoje();
    problema(await patch("vale-dos-ecos", { dias: 7 }), 404, "Este jogo não está no carrinho.");
    await comprar("vale-dos-ecos");
    problema(await patch("vale-dos-ecos", { dias: 7 }), 409, "Só aluguéis têm período.");
    await alugar("pista-neon", 3, d);
    invalido(await patch("pista-neon", { dias: 5 }), "dias", "Escolha 3, 7 ou 14 dias.");
    invalido(
      await patch("pista-neon", { inicio: addDays(d, -1) }),
      "inicio",
      "A data de início não pode ser no passado.",
    );
    invalido(
      await patch("pista-neon", { inicio: addDays(d, 31) }),
      "inicio",
      "Escolha um início em até 30 dias.",
    );
    const vazio = await patch("pista-neon", {});
    invalido(vazio, "(corpo)", "Informe dias ou inicio.");
  });

  it("renovar o aluguel ativo inicial por 7 dias", async () => {
    const antes = (await rentals()).find((r) => r.slug === "noite-sem-lua")!;
    const r = await renovar("noite-sem-lua", 7);
    expect(r.status, r.text).toBe(201);
    expect(cartSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.itens).toEqual([
      expect.objectContaining({
        jogo_id: NOITE.id,
        tipo: "aluguel",
        dias: 7,
        inicio: null,
        renovacao_de: antes.id,
        ultimo_dia: addDays(antes.ultimo_dia, 7),
        preco_vigente: reais(NOITE.aluguelCentavos.d7),
      }),
    ]);
    problema(await renovar("noite-sem-lua", 7), 409, "Este jogo já está no carrinho.");
  });

  it("renovação: PATCH com inicio é 409, só dias passa, e o limite de 60 dias vale na troca", async () => {
    await renovar("noite-sem-lua", 3);
    problema(
      await patch("noite-sem-lua", { inicio: await hoje() }),
      409,
      "A renovação não tem data de início.",
    );
    const r = await patch("noite-sem-lua", { dias: 14 });
    expect(r.status, r.text).toBe(200);
    expect(r.body.itens[0].dias).toBe(14);
    // empurra o aluguel perto do limite: último dia = hoje + 55; 14 dias passaria de hoje + 60
    const d = await hoje();
    await prisma.rental.updateMany({
      where: { sessionId, gameId: NOITE.id },
      data: { venceEm: new Date(Date.UTC(...ymd(addDays(d, 56)), 3)) },
    });
    problema(await patch("noite-sem-lua", { dias: 14 }), 409, "A renovação passaria do limite de 60 dias.");
    expect((await patch("noite-sem-lua", { dias: 3 })).status).toBe(200);
  });

  it("renovar o expirado: 409; passar de hoje + 60: 409; id de outro: 404", async () => {
    problema(await renovar("reino-de-quartzo", 7), 409, "Este aluguel expirou. Alugue de novo.");
    const noite = (await rentals()).find((r) => r.slug === "noite-sem-lua")!;
    const d = await hoje();
    await prisma.rental.update({
      where: { id: noite.id },
      data: { venceEm: new Date(Date.UTC(...ymd(addDays(d, 56)), 3)) },
    });
    problema(await renovar("noite-sem-lua", 7), 409, "A renovação passaria do limite de 60 dias.");
    expect((await renovar("noite-sem-lua", 3)).status).toBe(201);
    const nenhum = await auth(
      request(server).post("/api/rentals/00000000-0000-4000-8000-000000000000/renew"),
    ).send({ dias: 3 });
    problema(nenhum, 404, "Aluguel não encontrado.");
    problema(
      await auth(request(server).post("/api/rentals/abc/renew")).send({ dias: 3 }),
      404,
      "Aluguel não encontrado.",
    );
  });

  it("renovar encerrado: mesma mensagem do expirado", async () => {
    await cart();
    const q = (await rentals()).find((r) => r.slug === "noite-sem-lua")!;
    await prisma.rental.update({ where: { id: q.id }, data: { encerradoEm: new Date() } });
    problema(await renovar("noite-sem-lua", 3), 409, "Este aluguel expirou. Alugue de novo.");
  });

  it("aluguel de jogo alugado já na 1ª chamada da sessão: 409 (o estado inicial existe)", async () => {
    const hojeUtc = brasiliaDay(new Date());
    problema(await alugar("noite-sem-lua", 7, hojeUtc), 409, "Você já aluga este jogo. Use a renovação.");
  });

  it("renovar o aluguel de outra sessão: 404", async () => {
    const noite = (await rentals()).find((r) => r.slug === "noite-sem-lua")!;
    const b = await login(server, "auth_bug_user");
    const r = await request(server)
      .post(`/api/rentals/${noite.id}/renew`)
      .set("Authorization", `Bearer ${b.accessToken}`)
      .send({ dias: 3 });
    problema(r, 404, "Aluguel não encontrado.");
  });

  it("cupom: carrinho só de aluguéis é recusado; com compra fora de promoção, o aluguel fica fora", async () => {
    const d = await hoje();
    await alugar("pista-neon", 7, d);
    const so = await coupon("BEMVINDO10");
    problema(so, 422, "Este cupom não vale para aluguéis.");
    await comprar("vale-dos-ecos");
    const r = await coupon("BEMVINDO10");
    expect(r.status, r.text).toBe(200);
    expect(r.body.desconto_cupom).toBe(reais(Math.round(VALE.precoCentavos * 0.1)));
    const c: Cart = (await cart()).body;
    expect(c.total).toBe(reais(VALE.precoCentavos + PISTA.aluguelCentavos.d7) - c.desconto_cupom);
  });
});

function ymd(dia: string): [number, number, number] {
  const [a, m, d] = dia.split("-").map(Number);
  return [a!, m! - 1, d!];
}
