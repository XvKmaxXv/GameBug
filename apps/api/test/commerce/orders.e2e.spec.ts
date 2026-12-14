import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { type Order, orderSchema, orderSummarySchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const VALE = 3; // vale-dos-ecos, R$ 79,90
const NOITE = 20; // noite-sem-lua, R$ 79,90
const CPF = "529.982.247-25";

describe("pedidos e Pix", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  /** Cliente de uma sessão: as chamadas levam o token dela. */
  const cliente = (token: string, email = `qa+${randomUUID()}@exemplo.test`) => {
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
    const get = (url: string) => auth(request(server).get(url));
    const post = (url: string) => auth(request(server).post(url));
    const add = (jogo_id: number) => post("/api/cart/items").send({ jogo_id });
    const comprar = async (pagamento: object, cupom?: string) => {
      if (cupom) await post("/api/cart/coupon").send({ codigo: cupom });
      const total = ((await get("/api/cart")).body as { total: number }).total;
      return post("/api/checkout")
        .set("Idempotency-Key", randomUUID())
        .send({ comprador: { nome: "Ana Teste", cpf: CPF, email }, pagamento, total_esperado: total });
    };
    const cartao = {
      tipo: "cartao",
      numero: "4111111111111111",
      nome: "ANA TESTE",
      validade: "12/30",
      cvv: "123",
      parcelas: 1,
    };
    const avancar = (minutos: number) => post("/api/test/clock/advance").send({ minutos });
    const inbox = async () =>
      (await request(server).get("/api/inbox").query({ to: email })).body as { assunto: string }[];
    return { get, post, add, comprar, cartao, avancar, inbox };
  };
  let qa: ReturnType<typeof cliente>;

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideProvider(SLEEP).useValue(() => Promise.resolve()),
    }); // sem o atraso de 8 s do CHK_CUPOM_LENTO
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    qa = cliente((await login(server, "qa_user")).accessToken);
  });

  it("lista: os 3 iniciais e o novo no topo", async () => {
    const antes = await qa.get("/api/orders");
    expect(antes.status).toBe(200);
    expect((antes.body as { numero: string }[]).map((o) => o.numero)).toEqual([
      "GB-0003",
      "GB-0002",
      "GB-0001",
    ]);

    await qa.add(VALE);
    const novo = (await qa.comprar(qa.cartao)).body as Order;
    const r = await qa.get("/api/orders");
    const lista = r.body as { numero: string; quantidade: number; total: number; status: string }[];
    expect(lista.map((o) => o.numero)).toEqual([novo.numero, "GB-0003", "GB-0002", "GB-0001"]);
    expect(lista[0]).toMatchObject({ quantidade: 1, total: 79.9, status: "pago" });
    for (const o of lista) expect(orderSummarySchema.safeParse(o).success).toBe(true);
    expect(lista[0]).not.toHaveProperty("desconto_cupom");
  });

  it("detalhe: itens, preços, cupom, desconto e pagamento", async () => {
    await qa.add(VALE);
    const criado = (await qa.comprar(qa.cartao, "BEMVINDO10")).body as Order;
    const r = await qa.get(`/api/orders/${criado.id}`);
    expect(r.status, r.text).toBe(200);
    expect(orderSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toMatchObject({
      id: criado.id,
      status: "pago",
      itens: [{ jogo_id: VALE, preco_pago: 79.9, preco_original: 79.9 }],
      subtotal: 79.9,
      cupom: "BEMVINDO10",
      desconto_cupom: 7.99,
      total: 71.91,
      pagamento: { tipo: "cartao", final: "1111", parcelas: 1 },
    });
  });

  it("404 para id inexistente ou que não é uuid", async () => {
    for (const id of [randomUUID(), "nao-e-uuid"]) {
      const r = await qa.get(`/api/orders/${id}`);
      expect(r.status).toBe(404);
      expect(r.body.detail).toBe("Pedido não encontrado.");
      expect((await qa.post(`/api/orders/${id}/pix/confirm`)).status).toBe(404);
    }
  });

  it("sem login: 401", async () => {
    expect((await request(server).get("/api/orders")).status).toBe(401);
    expect((await request(server).get(`/api/orders/${randomUUID()}`)).status).toBe(401);
    expect((await request(server).post(`/api/orders/${randomUUID()}/pix/confirm`)).status).toBe(401);
  });

  describe("Pix", () => {
    const pix = async () => {
      await qa.add(VALE);
      const r = await qa.comprar({ tipo: "pix" }, "UMAVEZ");
      expect(r.status, r.text).toBe(201);
      return r.body as Order;
    };
    const biblioteca = async () =>
      ((await qa.get("/api/library")).body.comprados as { jogo_id: number }[]).map((l) => l.jogo_id);

    it("confirmar: pago, biblioteca, UMAVEZ consumido e e-mail; repetir não duplica nada", async () => {
      const o = await pix();
      expect(o.status).toBe("aguardando_pagamento");
      expect(await biblioteca()).not.toContain(VALE);

      const r = await qa.post(`/api/orders/${o.id}/pix/confirm`);
      expect(r.status, r.text).toBe(200);
      expect(orderSchema.safeParse(r.body).success).toBe(true);
      expect(r.body).toMatchObject({ id: o.id, status: "pago", pagamento: { tipo: "pix" } });
      expect(await biblioteca()).toContain(VALE);
      expect(await prisma.couponUse.count({ where: { codigo: "UMAVEZ" } })).toBe(1);
      const confirmados = async () =>
        (await qa.inbox()).filter((e) => e.assunto === `Pedido ${o.numero} confirmado`).length;
      expect(await confirmados()).toBe(1);

      const deNovo = await qa.post(`/api/orders/${o.id}/pix/confirm`);
      expect(deNovo.status).toBe(200);
      expect(deNovo.body.status).toBe("pago");
      expect(await confirmados()).toBe(1);
      expect(await prisma.libraryEntry.count({ where: { gameId: VALE } })).toBe(1);
    });

    it("confirmações simultâneas: um só e-mail e uma só entrada", async () => {
      const o = await pix();
      const rs = await Promise.all([1, 2, 3].map(() => qa.post(`/api/orders/${o.id}/pix/confirm`)));
      expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
      expect((await qa.inbox()).filter((e) => e.assunto === `Pedido ${o.numero} confirmado`)).toHaveLength(1);
      expect(await prisma.libraryEntry.count({ where: { gameId: VALE } })).toBe(1);
    });

    it("vencido: expirado no detalhe e na lista, confirmar dá 409 e o jogo volta ao carrinho", async () => {
      const o = await pix();
      expect((await qa.add(VALE)).status).toBe(409);
      await qa.avancar(30);
      expect((await qa.get(`/api/orders/${o.id}`)).body.status).toBe("expirado");
      const lista = (await qa.get("/api/orders")).body as { id: string; status: string }[];
      expect(lista.find((x) => x.id === o.id)?.status).toBe("expirado");

      const r = await qa.post(`/api/orders/${o.id}/pix/confirm`);
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Este Pix expirou.");
      expect(await biblioteca()).not.toContain(VALE);
      expect(await prisma.couponUse.count({ where: { codigo: "UMAVEZ" } })).toBe(0);
      expect((await qa.add(VALE)).status).toBe(201);
    });

    it("pedido de cartão: 409 Este pedido não é Pix.", async () => {
      await qa.add(NOITE);
      const o = (await qa.comprar(qa.cartao)).body as Order;
      const r = await qa.post(`/api/orders/${o.id}/pix/confirm`);
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Este pedido não é Pix.");
    });
  });

  describe("dois Pix com UMAVEZ", () => {
    const doisPix = async (c: ReturnType<typeof cliente>) => {
      const ids: Order[] = [];
      for (const jogo of [VALE, NOITE]) {
        await c.add(jogo);
        const r = await c.comprar({ tipo: "pix" }, "UMAVEZ");
        expect([200, 201], r.text).toContain(r.status); // o checkout_bug_user responde 200 (CHK_STATUS_201_VIRA_200)
        ids.push(r.body as Order);
      }
      return ids;
    };

    it("qa_user: o 1º confirma, o 2º dá 409 e continua aguardando", async () => {
      const [a, b] = await doisPix(qa);
      expect((await qa.post(`/api/orders/${a!.id}/pix/confirm`)).status).toBe(200);
      const r = await qa.post(`/api/orders/${b!.id}/pix/confirm`);
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Você já usou este cupom.");
      expect((await qa.get(`/api/orders/${b!.id}`)).body.status).toBe("aguardando_pagamento");
      const lib = (await qa.get("/api/library")).body.comprados as { jogo_id: number }[];
      expect(lib.map((l) => l.jogo_id)).toContain(VALE);
      expect(lib.map((l) => l.jogo_id)).not.toContain(NOITE);
    });

    it("CHK_UMAVEZ_REUTILIZAVEL (checkout_bug_user): os dois confirmam", async () => {
      const bug = cliente((await login(server, "checkout_bug_user")).accessToken);
      const [a, b] = await doisPix(bug);
      expect((await bug.post(`/api/orders/${a!.id}/pix/confirm`)).status).toBe(200);
      expect((await bug.post(`/api/orders/${b!.id}/pix/confirm`)).status).toBe(200);
    });
  });

  describe("jogo que o Pix vencido já tem na biblioteca", () => {
    /** Pix de VALE, vence (31 min), VALE volta ao carrinho (o Pix vencido não segura o jogo). */
    const pixVencido = async (c: ReturnType<typeof cliente>) => {
      await c.add(VALE);
      const pix = (await c.comprar({ tipo: "pix" })).body as Order;
      await c.avancar(31);
      expect((await c.add(VALE)).status).toBe(201);
      return pix;
    };

    it("qa_user: o relógio volta, o jogo já foi pago por cartão e o Pix não confirma (409)", async () => {
      const pix = await pixVencido(qa);
      expect((await qa.comprar(qa.cartao)).status).toBe(201);
      await qa.post("/api/test/clock/reset");
      const r = await qa.post(`/api/orders/${pix.id}/pix/confirm`);
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Você já tem este jogo.");
      expect((await qa.get(`/api/orders/${pix.id}`)).body.status).toBe("aguardando_pagamento");
    });

    it("qa_user: o Pix volta e é confirmado, e o carrinho com o mesmo jogo não paga de novo (409)", async () => {
      const pix = await pixVencido(qa);
      await qa.post("/api/test/clock/reset");
      expect((await qa.post(`/api/orders/${pix.id}/pix/confirm`)).status).toBe(200);
      const r = await qa.comprar(qa.cartao);
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Você já tem este jogo.");
      const pedidos = (await qa.get("/api/orders")).body as { status: string }[];
      expect(pedidos.filter((o) => o.status === "pago")).toHaveLength(4); // 3 iniciais + o Pix
    });

    it("checkout_bug_user (CHK_ACEITA_JOGO_COMPRADO): confirma e paga de novo", async () => {
      const bug = cliente((await login(server, "checkout_bug_user")).accessToken);
      const pix = await pixVencido(bug);
      expect((await bug.comprar(bug.cartao)).status).toBeLessThan(300);
      await bug.post("/api/test/clock/reset");
      expect((await bug.post(`/api/orders/${pix.id}/pix/confirm`)).status).toBe(200);
    });
  });

  it("isolamento: a sessão B não vê o pedido da A e tem biblioteca própria", async () => {
    await qa.add(VALE);
    const o = (await qa.comprar({ tipo: "pix" })).body as Order;
    const b = cliente((await login(server, "qa_user")).accessToken);
    expect((await b.get(`/api/orders/${o.id}`)).status).toBe(404);
    expect((await b.post(`/api/orders/${o.id}/pix/confirm`)).status).toBe(404);
    const lista = (await b.get("/api/orders")).body as { id: string }[];
    expect(lista.map((x) => x.id)).not.toContain(o.id);
    await qa.post(`/api/orders/${o.id}/pix/confirm`);
    const lib = (await b.get("/api/library")).body.comprados as { jogo_id: number }[];
    expect(lib.map((l) => l.jogo_id)).not.toContain(VALE);
  });

  it("CHK_PEDIDO_SEM_DESCONTO: o detalhe do checkout_bug_user vem sem desconto_cupom; a lista não muda", async () => {
    const bug = cliente((await login(server, "checkout_bug_user")).accessToken);
    await bug.add(VALE);
    const o = (await bug.comprar(bug.cartao, "BEMVINDO10")).body as Order;
    const r = await bug.get(`/api/orders/${o.id}`);
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("desconto_cupom");
    expect(r.body).toMatchObject({ cupom: "BEMVINDO10", subtotal: 79.9, total: 71.91 });
    expect((await bug.get("/api/orders")).body[0]).toMatchObject({ id: o.id, total: 71.91 });
  });

  it("lista: no empate de data, o número em ordem numérica (GB-100000, GB-10000, GB-9999)", async () => {
    const l = await login(server, "qa_user");
    const c = cliente(l.accessToken);
    expect((await c.get("/api/orders")).status).toBe(200); // cria os 3 pedidos iniciais
    const pedidos = await prisma.order.findMany({
      where: { sessionId: l.sessionId },
      orderBy: { numero: "asc" },
    });
    const quando = pedidos[0]!.createdAt;
    const numeros = ["GB-9999", "GB-10000", "GB-100000"];
    for (const [i, p] of pedidos.entries()) {
      await prisma.order.update({ where: { id: p.id }, data: { numero: numeros[i]!, createdAt: quando } });
    }
    const lista = (await c.get("/api/orders")).body as { numero: string }[];
    expect(lista.map((o) => o.numero)).toEqual(["GB-100000", "GB-10000", "GB-9999"]);
  });
});
