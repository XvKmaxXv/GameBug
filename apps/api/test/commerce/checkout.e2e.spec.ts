import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { type CheckoutRequest, type Order, orderSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CheckoutService } from "../../src/commerce/checkout.service";
import { InboxService } from "../../src/inbox/inbox.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { testDatabaseUrl, truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const VALE = 3; // vale-dos-ecos, R$ 79,90, sem promoção
const NOITE = 20; // noite-sem-lua, R$ 79,90, sem promoção
const CAVALEIROS = 1; // cavaleiros-da-aurora, R$ 149,90, promoção R$ 99,90 por 3 dias
const ESPELHOS = 32; // casa-dos-espelhos, R$ 49,90, sem promoção
const ESTRELA = 2; // estrela-de-ferro, R$ 100,00
const LABIRINTO = 8; // labirinto-de-vidro, R$ 29,90
const ULTIMO = 12; // ultimo-farol, R$ 69,90
const DRIFT = 21; // drift-urbano, R$ 69,90

const CPF = "529.982.247-25";
const mmaa = (d: Date) =>
  `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCFullYear() % 100).padStart(2, "0")}`;

describe("checkout (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;
  let sessionId: string;
  let email: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const cart = () => auth(request(server).get("/api/cart"));
  const add = (jogo_id: number) => auth(request(server).post("/api/cart/items")).send({ jogo_id });
  const coupon = (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo });
  const total = async () => (await cart()).body.total as number;

  const cartao = (over: Record<string, unknown> = {}) => ({
    tipo: "cartao",
    numero: "4111 1111 1111 1111",
    nome: "ANA TESTE",
    validade: "12/30",
    cvv: "123",
    parcelas: 1,
    ...over,
  });
  const corpo = (pagamento: Record<string, unknown>, total_esperado: number, comprador = {}) => ({
    comprador: { nome: "Ana Teste", cpf: CPF, email, ...comprador },
    pagamento,
    total_esperado,
  });
  const checkout = (body: unknown, key: string | null = randomUUID()) => {
    const r = auth(request(server).post("/api/checkout"));
    return (key === null ? r : r.set("Idempotency-Key", key)).send(body as object);
  };
  const pagar = async (pagamento: Record<string, unknown> = cartao(), key?: string) =>
    checkout(corpo(pagamento, await total()), key);

  const problema = (r: request.Response, status: number, detail: string) => {
    expect(r.status, r.text).toBe(status);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body.detail).toBe(detail);
  };
  const campo = (r: request.Response, nome: string, mensagem?: string) => {
    expect(r.status, r.text).toBe(422);
    const e = (r.body.errors as { campo: string; mensagem: string }[]).find((x) => x.campo === nome);
    expect(e, r.text).toBeDefined();
    if (mensagem) expect(e!.mensagem).toBe(mensagem);
  };
  const inbox = async () =>
    (await request(server).get("/api/inbox").query({ to: email })).body as {
      assunto: string;
      corpo_texto: string;
      links: string[];
    }[];
  const pedidos = () => prisma.order.count({ where: { sessionId } });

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
    email = `qa+${randomUUID()}@exemplo.test`;
  });

  it("cartão aprovado: 201, pago, biblioteca, carrinho vazio e e-mail", async () => {
    await add(VALE);
    const r = await pagar(cartao({ parcelas: 2 }));
    expect(r.status, r.text).toBe(201);
    expect(orderSchema.safeParse(r.body).success, r.text).toBe(true);
    const o = r.body as Order;
    expect(o).toMatchObject({
      numero: "GB-0004",
      status: "pago",
      itens: [
        {
          jogo_id: VALE,
          slug: "vale-dos-ecos",
          nome: "Vale dos Ecos",
          preco_pago: 79.9,
          preco_original: 79.9,
        },
      ],
      subtotal: 79.9,
      cupom: null,
      desconto_cupom: 0,
      total: 79.9,
      pagamento: { tipo: "cartao", final: "1111", parcelas: 2 },
      comprador_email: email,
    });
    // A data do pedido segue o relógio da sessão.
    expect(Math.abs(Date.parse((await cart()).body.agora as string) - Date.parse(o.criado_em))).toBeLessThan(
      60_000,
    );

    const lib = (await auth(request(server).get("/api/library"))).body.comprados as { jogo_id: number }[];
    expect(lib.map((l) => l.jogo_id)).toContain(VALE);
    expect((await cart()).body).toMatchObject({ itens: [], quantidade: 0, cupom: null, total: 0 });
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s).toMatchObject({ orderSeq: 4, cardOrdersPaid: 1, cartCoupon: null, cartHoldUntil: null });

    const mails = await inbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]!.assunto).toBe("Pedido GB-0004 confirmado");
    expect(mails[0]!.corpo_texto).toContain("Vale dos Ecos");
    expect(mails[0]!.corpo_texto).toContain("R$ 79,90");
    expect(mails[0]!.links.some((l) => l.endsWith(`/pedidos/${o.id}`))).toBe(true);
  });

  it("a mesma chave de novo → 200 com o mesmo pedido, sem cobrar de novo", async () => {
    await add(VALE);
    const t = await total();
    const a = await checkout(corpo(cartao(), t), "chave-1");
    expect(a.status).toBe(201);
    const b = await checkout(corpo(cartao(), t), "chave-1");
    expect(b.status, b.text).toBe(200);
    expect(b.body.id).toBe(a.body.id);
    expect(b.body).toEqual(a.body);
    expect(await pedidos()).toBe(4);
    expect(await inbox()).toHaveLength(1);
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.cardOrdersPaid).toBe(1);
  });

  it("Foco 1: envios simultâneos com a mesma chave → 1 pedido", async () => {
    await add(VALE);
    const body = corpo(cartao(), await total());
    const rs = await Promise.all([checkout(body, "mesma"), checkout(body, "mesma")]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(rs[0].body.id).toBe(rs[1].body.id);
    expect(await pedidos()).toBe(4);
  });

  it("Foco 1: envios simultâneos com chaves diferentes → 1 pedido e 409 carrinho vazio", async () => {
    await add(VALE);
    const body = corpo(cartao(), await total());
    const rs = await Promise.all([checkout(body, "k-a"), checkout(body, "k-b")]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    problema(
      rs.find((r) => r.status === 409)!,
      409,
      "Seu carrinho está vazio.",
    );
    expect(await pedidos()).toBe(4);
  });

  it("carrinho vazio → 409", async () => {
    problema(await checkout(corpo(cartao(), 0)), 409, "Seu carrinho está vazio.");
    expect(await pedidos()).toBe(3);
  });

  it("recusado e saldo insuficiente → 402, pedido recusado, carrinho intacto, UMAVEZ livre", async () => {
    await add(VALE);
    expect((await coupon("UMAVEZ")).status).toBe(200);
    const { agora: _a, ...antes } = (await cart()).body;

    const r1 = await pagar(cartao({ numero: "4000 0000 0000 0002" }));
    problema(r1, 402, "Pagamento recusado pelo emissor.");
    const r2 = await pagar(cartao({ numero: "4000000000009995" }));
    problema(r2, 402, "Saldo insuficiente.");

    const recusados = await prisma.order.findMany({
      where: { sessionId, status: "recusado" },
      orderBy: { numero: "asc" },
    });
    expect(recusados.map((o) => [o.numero, o.cartaoFinal, o.cupom])).toEqual([
      ["GB-0004", "0002", "UMAVEZ"],
      ["GB-0005", "9995", "UMAVEZ"],
    ]);
    const { agora: _d, ...depois } = (await cart()).body;
    expect(depois).toEqual(antes);
    expect(await prisma.couponUse.count({ where: { sessionId } })).toBe(0);
    expect(await prisma.libraryEntry.count({ where: { sessionId, gameId: VALE } })).toBe(0);
    expect(await inbox()).toHaveLength(0);

    // A mesma chave de um pedido recusado repete a recusa, sem criar outro pedido.
    const k = await pagar(cartao({ numero: "4000 0000 0000 0002" }), "recusa-1");
    const k2 = await pagar(cartao({ numero: "4000 0000 0000 0002" }), "recusa-1");
    problema(k, 402, "Pagamento recusado pelo emissor.");
    problema(k2, 402, "Pagamento recusado pelo emissor.");
    expect(await pedidos()).toBe(6);

    // Depois, com um cartão bom, paga e consome o UMAVEZ.
    const ok = await pagar();
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({
      numero: "GB-0007",
      cupom: "UMAVEZ",
      desconto_cupom: 11.99,
      total: 67.91,
    });
  });

  it("Pix → 201 aguardando, código e expira_em = criado_em + 30 min, e-mail do Pix", async () => {
    await add(VALE);
    await add(NOITE);
    const r = await pagar({ tipo: "pix" });
    expect(r.status, r.text).toBe(201);
    expect(orderSchema.safeParse(r.body).success).toBe(true);
    const o = r.body as Order;
    expect(o.status).toBe("aguardando_pagamento");
    if (o.pagamento.tipo !== "pix") throw new Error("esperava Pix");
    expect(o.pagamento.codigo.length).toBeGreaterThan(20);
    expect(Date.parse(o.pagamento.expira_em) - Date.parse(o.criado_em)).toBe(30 * 60_000);
    expect((await cart()).body.quantidade).toBe(0);
    expect(await prisma.libraryEntry.count({ where: { sessionId, gameId: VALE } })).toBe(0);
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.cardOrdersPaid).toBe(0);

    // O código é determinístico pelo pedido: a releitura pela mesma chave traz o mesmo.
    const mails = await inbox();
    expect(mails.map((m) => m.assunto)).toEqual(["Pague seu Pix: pedido GB-0004"]);
    expect(mails[0]!.corpo_texto).toContain(o.pagamento.codigo);
    expect(mails[0]!.corpo_texto).toContain("30 minutos");
    expect(mails[0]!.corpo_texto).toContain("R$ 159,80");
    expect(mails[0]!.links.some((l) => l.endsWith(`/pedidos/${o.id}`))).toBe(true);
  });

  it("Foco 2: total_esperado antigo depois de avançar o relógio → 409 com o carrinho novo", async () => {
    await add(CAVALEIROS);
    const antigo = await total();
    expect(antigo).toBe(99.9);
    await auth(request(server).post("/api/test/clock/advance")).send({ minutos: 3 * 1440 });
    const r = await checkout(corpo(cartao(), antigo));
    problema(r, 409, "Os preços mudaram. Confira o novo total.");
    expect(r.body.carrinho).toMatchObject({ subtotal: 149.9, total: 149.9, quantidade: 1 });
    expect(r.body.carrinho.itens[0]).toMatchObject({ jogo_id: CAVALEIROS, em_promocao: false });
    expect(await pedidos()).toBe(3);
    // Com o total novo, paga.
    expect((await checkout(corpo(cartao(), 149.9))).status).toBe(201);
  });

  it("Foco 2: o cupom que deixou de valer sai, com aviso no carrinho do 409", async () => {
    await add(ESTRELA);
    expect((await coupon("UMAVEZ")).status).toBe(200);
    const antigo = await total();
    const pago = await prisma.order.findFirstOrThrow({ where: { sessionId } });
    await prisma.couponUse.create({ data: { sessionId, codigo: "UMAVEZ", orderId: pago.id } });
    const r = await checkout(corpo(cartao(), antigo));
    problema(r, 409, "Os preços mudaram. Confira o novo total.");
    expect(r.body.carrinho).toMatchObject({
      cupom: null,
      total: 100,
      aviso_cupom: "Você já usou este cupom.",
    });
    // O cupom saiu de verdade: a próxima leitura não repete o aviso.
    expect((await cart()).body).toMatchObject({ cupom: null, aviso_cupom: null });
  });

  it("Foco 3: entradas estranhas", async () => {
    await add(ESPELHOS);
    const t = await total();
    const agora = new Date((await cart()).body.agora as string);
    const mesAnterior = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - 1, 15));

    campo(await checkout(corpo(cartao(), t, { cpf: "111.111.111-11" })), "comprador.cpf");
    campo(await checkout(corpo(cartao(), t, { cpf: "529.982.247-26" })), "comprador.cpf");
    campo(await checkout(corpo(cartao(), t, { nome: "Ana" })), "comprador.nome");
    campo(await checkout(corpo(cartao(), t, { email: "ana@" })), "comprador.email");
    campo(await checkout(corpo(cartao({ numero: "4111 1111 1111 1112" }), t)), "pagamento.numero");
    for (const validade of ["13/30", "00/30", "1/30"]) {
      campo(await checkout(corpo(cartao({ validade }), t)), "pagamento.validade");
    }
    campo(
      await checkout(corpo(cartao({ validade: mmaa(mesAnterior) }), t)),
      "pagamento.validade",
      "Cartão vencido.",
    );
    campo(await checkout(corpo(cartao({ cvv: "12" }), t)), "pagamento.cvv");
    campo(await checkout(corpo(cartao({ parcelas: 7 }), t)), "pagamento.parcelas");
    // R$ 49,90: 5x e 6x ficam abaixo da parcela mínima de R$ 10,00.
    campo(await checkout(corpo(cartao({ parcelas: 6 }), t)), "pagamento.parcelas");
    campo(await checkout(corpo(cartao({ parcelas: 5 }), t)), "pagamento.parcelas");
    campo(await checkout(corpo({ tipo: "boleto" }, t)), "pagamento.tipo");
    campo(
      await checkout({ comprador: { nome: "Ana Teste", cpf: CPF, email }, pagamento: { tipo: "pix" } }),
      "total_esperado",
    );
    expect(await pedidos()).toBe(3);

    // Válidos: CPF sem máscara, cartão sem espaços, validade no mês corrente, 4x num total de R$ 49,90.
    const ok = await checkout(
      corpo(cartao({ numero: "4111111111111111", validade: mmaa(agora), parcelas: 4 }), t, {
        cpf: "52998224725",
      }),
    );
    expect(ok.status, ok.text).toBe(201);
    expect(ok.body.pagamento).toEqual({ tipo: "cartao", final: "1111", parcelas: 4 });
  });

  it("UMAVEZ usado num pedido pago → aplicar de novo dá 409", async () => {
    await add(VALE);
    await coupon("UMAVEZ");
    const r = await pagar();
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ cupom: "UMAVEZ", desconto_cupom: 11.99, total: 67.91 });
    expect(await prisma.couponUse.count({ where: { sessionId, codigo: "UMAVEZ" } })).toBe(1);
    await add(NOITE);
    problema(await coupon("UMAVEZ"), 409, "Você já usou este cupom.");
  });

  it("várias compras: numeração sequencial e biblioteca", async () => {
    await add(LABIRINTO);
    expect((await pagar()).body.numero).toBe("GB-0004");
    await add(ULTIMO);
    await add(DRIFT);
    expect((await pagar({ tipo: "pix" })).body.numero).toBe("GB-0005");
    await add(VALE);
    const c = await pagar();
    expect(c.body.numero).toBe("GB-0006");
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s).toMatchObject({ orderSeq: 6, cardOrdersPaid: 2, cartHoldUntil: null });
    // qa_user: a 2ª compra por cartão esvazia o carrinho na hora.
    expect((await cart()).body.quantidade).toBe(0);
    problema(await pagar(), 409, "Seu carrinho está vazio.");
  });

  it("sem Idempotency-Key ou com chave longa → 422; sem login → 401", async () => {
    await add(VALE);
    const t = await total();
    campo(await checkout(corpo(cartao(), t), null), "Idempotency-Key");
    campo(await checkout(corpo(cartao(), t), "x".repeat(101)), "Idempotency-Key");
    expect((await checkout(corpo(cartao(), t), "x".repeat(100))).status).toBe(201);
    const r = await request(server)
      .post("/api/checkout")
      .set("Idempotency-Key", "k")
      .send(corpo(cartao(), t));
    expect(r.status).toBe(401);
  });

  it("o banco não guarda o número completo do cartão nem o CVV", async () => {
    await add(VALE);
    await pagar(cartao({ cvv: "987" }));
    await add(NOITE);
    await pagar(cartao({ numero: "4000 0000 0000 0002", cvv: "987" }));
    const rows = await prisma.$queryRaw<
      Record<string, unknown>[]
    >`SELECT * FROM orders WHERE session_id = ${sessionId}::uuid`;
    const texto = JSON.stringify(rows);
    expect(texto).not.toContain("4111111111111111");
    expect(texto).not.toContain("4111 1111 1111 1111");
    expect(texto).not.toContain("4000000000000002");
    for (const row of rows) {
      expect(Object.keys(row).some((k) => /cvv|numero_cartao|card_number/i.test(k))).toBe(false);
      expect(Object.values(row)).not.toContain("987");
    }
  });

  it("a hora do pedido vem do relógio lido na transação, e não do `session` da requisição", async () => {
    await add(VALE);
    const desatualizada = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    // Um avanço de 2 dias que chega entre a leitura da sessão e a transação do checkout.
    await prisma.testSession.update({
      where: { id: sessionId },
      data: { clockOffsetSeconds: desatualizada.clockOffsetSeconds + 2 * 86400 },
    });
    const antes = Date.now();
    const { order } = await app
      .get(CheckoutService)
      .checkout(
        desatualizada,
        randomUUID(),
        corpo(cartao(), await total()) as unknown as CheckoutRequest,
        "http://localhost",
      );
    const criado = Date.parse(order.criado_em);
    expect(criado).toBeGreaterThanOrEqual(antes + 2 * 86400_000 - 1000);
    expect(criado).toBeLessThanOrEqual(Date.now() + 2 * 86400_000 + 1000);
  });
});

describe("checkout com o pool de conexões pequeno", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    // Pool de 4 conexões: a transação do checkout não pode pedir uma 2ª conexão (esperaria para sempre).
    app = await createTestApp({ env: { DATABASE_URL: `${testDatabaseUrl()}?connection_limit=4` } });
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("20 checkouts simultâneos de sessões diferentes do qa_user → todos 201", async () => {
    const sessoes = [];
    for (let i = 0; i < 20; i++) {
      const { accessToken } = await login(server, "qa_user");
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${accessToken}`);
      expect((await auth(request(server).post("/api/cart/items")).send({ jogo_id: VALE })).status).toBe(201);
      sessoes.push(auth);
    }
    const rs = await Promise.all(
      sessoes.map((auth, i) =>
        auth(request(server).post("/api/checkout"))
          .set("Idempotency-Key", `k-${i}`)
          .send({
            comprador: { nome: "Ana Teste", cpf: CPF, email: `qa+pool-${i}@exemplo.test` },
            pagamento:
              i % 2 === 0
                ? {
                    tipo: "cartao",
                    numero: "4111 1111 1111 1111",
                    nome: "ANA TESTE",
                    validade: "12/30",
                    cvv: "123",
                    parcelas: 1,
                  }
                : { tipo: "pix" },
            total_esperado: 79.9,
          }),
      ),
    );
    expect(rs.map((r) => r.status)).toEqual(Array(20).fill(201));
  }, 60_000);
});

describe("checkout com a caixa de e-mail fora do ar", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) =>
        b
          .overrideProvider(InboxService)
          .useValue({ send: () => Promise.reject(new Error("caixa fora do ar")) }),
    });
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("o pedido já gravado responde 201 mesmo se o e-mail falhar", async () => {
    const { accessToken, sessionId } = await login(server, "qa_user");
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${accessToken}`);
    await auth(request(server).post("/api/cart/items")).send({ jogo_id: VALE });
    const r = await auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", "k")
      .send({
        comprador: { nome: "Ana Teste", cpf: CPF, email: "qa+falha@exemplo.test" },
        pagamento: { tipo: "pix" },
        total_esperado: 79.9,
      });
    expect(r.status, r.text).toBe(201);
    expect(r.body.status).toBe("aguardando_pagamento");
    expect(await app.get(PrismaService).order.count({ where: { sessionId } })).toBe(4);
  });
});
