import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Cart } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REAL_NOW } from "../../src/common/real-now";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const VALE = 3; // vale-dos-ecos, R$ 79,90
const NOITE = 20; // noite-sem-lua, R$ 79,90
const ULTIMO = 12; // ultimo-farol, R$ 69,90
const DRIFT = 21; // drift-urbano, R$ 69,90
const ESTRELA = 2; // estrela-de-ferro, R$ 100,00 (15% sem fração de centavo, igual com CHK_TOTAL_CENTAVO)

const mmaa = (d: Date) =>
  `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCFullYear() % 100).padStart(2, "0")}`;

/** `checkout_bug_user` (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;
    const sleep = vi.fn(() => Promise.resolve());
    /** Hora real simulada (só a janela do CHK_PAGAMENTO_DUPLICADO lê). */
    const relogio = { t: Date.now() };

    const cliente = (token: string, sessionId: string) => {
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
      const email = `qa+${randomUUID()}@exemplo.test`;
      const c = {
        sessionId,
        cart: () => auth(request(server).get("/api/cart")),
        add: (jogo_id: number) => auth(request(server).post("/api/cart/items")).send({ jogo_id }),
        coupon: (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo }),
        pagar: async (pagamento: Record<string, unknown> = {}, key: string = randomUUID()) => {
          const total = (await c.cart()).body.total as number;
          return auth(request(server).post("/api/checkout"))
            .set("Idempotency-Key", key)
            .send({
              comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email },
              pagamento: {
                tipo: "cartao",
                numero: "4111 1111 1111 1111",
                nome: "ANA TESTE",
                validade: "12/30",
                cvv: "123",
                parcelas: 1,
                ...pagamento,
              },
              total_esperado: total,
            });
        },
        pix: async () => c.pagar({ tipo: "pix" }),
        pedidos: () => prisma.order.findMany({ where: { sessionId }, orderBy: { numero: "asc" } }),
      };
      return c;
    };
    const usuarios = async () => {
      const b = await login(server, "checkout_bug_user");
      const q = await login(server, "qa_user");
      return { bug: cliente(b.accessToken, b.sessionId), qa: cliente(q.accessToken, q.sessionId) };
    };
    /** Status de criação: 200 com o CHK_STATUS_201_VIRA_200 (que o checkout_bug_user também tem). */
    const criado = ligado ? 200 : 201;

    beforeAll(async () => {
      app = await createTestApp({
        env,
        configure: (b) =>
          b
            .overrideProvider(SLEEP)
            .useValue(sleep)
            .overrideProvider(REAL_NOW)
            .useValue(() => new Date(relogio.t)),
      });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => app.close());
    beforeEach(async () => {
      await truncateAll(prisma);
      relogio.t = Date.now();
    });

    it(`CHK_VALIDADE_PASSADA ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const agora = new Date((await qa.cart()).body.agora as string);
      const anterior = mmaa(new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - 1, 15)));
      for (const c of [bug, qa]) await c.add(VALE);

      const q = await qa.pagar({ validade: anterior });
      expect(q.status).toBe(422);
      expect(q.body.errors).toEqual([{ campo: "pagamento.validade", mensagem: "Cartão vencido." }]);
      // Mês fora de 01-12 continua recusado nos dois.
      expect((await bug.pagar({ validade: "13/30" })).status).toBe(422);

      const b = await bug.pagar({ validade: anterior });
      if (ligado) {
        expect(b.status, b.text).toBe(criado);
        expect(b.body.status).toBe("pago");
      } else {
        expect(b.status).toBe(422);
        expect(b.body.errors).toEqual(q.body.errors);
      }
    });

    it(`CHK_UMAVEZ_REUTILIZAVEL ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) {
        await c.add(VALE);
        expect((await c.coupon("UMAVEZ")).status).toBe(200);
        expect((await c.pagar()).body).toMatchObject({ status: "pago", cupom: "UMAVEZ" });
        await c.add(ESTRELA);
      }
      const q = await qa.coupon("UMAVEZ");
      expect(q.status).toBe(409);
      expect(q.body.detail).toBe("Você já usou este cupom.");

      const b = await bug.coupon("UMAVEZ");
      if (ligado) {
        expect(b.status).toBe(200);
        const p = await bug.pagar();
        expect(p.status, p.text).toBe(criado);
        expect(p.body).toMatchObject({ status: "pago", cupom: "UMAVEZ", desconto_cupom: 15, total: 85 });
        expect(await prisma.couponUse.count({ where: { sessionId: bug.sessionId } })).toBe(1);
      } else {
        expect(b.status).toBe(409);
        expect(b.body.detail).toBe(q.body.detail);
      }
    });

    it(`CHK_STATUS_201_VIRA_200 ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) await c.add(VALE);
      expect((await qa.pagar()).status).toBe(201);
      const b = await bug.pagar({}, "chave-x");
      expect(b.status).toBe(ligado ? 200 : 201);
      expect(b.body.status).toBe("pago");
      // A releitura pela mesma chave é 200 nos dois casos.
      expect((await bug.pagar({}, "chave-x")).status).toBe(200);
    });

    it(`CHK_PAGAMENTO_DUPLICADO ${ligado ? "ligado" : "desligado"}: 2ª compra por cartão duplica`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) {
        // 1ª compra por cartão: o 2º envio acha o carrinho vazio.
        await c.add(VALE);
        expect((await c.pagar()).status).toBe(c === bug ? criado : 201);
        const r = await c.pagar();
        expect(r.status).toBe(409);
        expect(r.body.detail).toBe("Seu carrinho está vazio.");
        await c.add(ESTRELA);
        expect((await c.coupon("UMAVEZ")).status).toBe(200);
      }

      // 2ª compra por cartão: dois envios de chaves diferentes, em sequência.
      const q1 = await qa.pagar();
      const q2 = await qa.pagar();
      expect(q1.status).toBe(201);
      expect(q2.status).toBe(409);
      expect(q2.body.detail).toBe("Seu carrinho está vazio.");

      const b1 = await bug.pagar();
      expect(b1.status).toBe(criado);
      expect(b1.body).toMatchObject({ status: "pago", cupom: "UMAVEZ", total: 85 });
      if (ligado) {
        // O carrinho fica retido pela janela.
        const retido = (await bug.cart()).body as Cart;
        expect(retido.itens.map((i) => i.jogo_id)).toEqual([ESTRELA]);
      }
      const b2 = await bug.pagar();
      if (ligado) {
        expect(b2.status, b2.text).toBe(criado);
        expect(b2.body.id).not.toBe(b1.body.id);
        expect(b2.body).toMatchObject({
          status: "pago",
          cupom: "UMAVEZ",
          desconto_cupom: b1.body.desconto_cupom,
          total: b1.body.total,
          itens: b1.body.itens,
        });
        const lib = await prisma.libraryEntry.findMany({
          where: { sessionId: bug.sessionId, gameId: ESTRELA },
        });
        expect(lib).toHaveLength(1);
        expect(lib[0]!.orderId).toBe(b1.body.id);
        const s = await prisma.testSession.findUniqueOrThrow({ where: { id: bug.sessionId } });
        expect(s).toMatchObject({ cardOrdersPaid: 2, cartHoldUntil: null, cartCoupon: null });
        expect((await bug.cart()).body.quantidade).toBe(0);
      } else {
        expect(b2.status).toBe(409);
        expect(b2.body.detail).toBe("Seu carrinho está vazio.");
      }
      relogio.t += 3001;
      const b3 = await bug.pagar();
      expect(b3.status).toBe(409);
      expect(b3.body.detail).toBe("Seu carrinho está vazio.");
      const pagos = (await bug.pedidos()).filter((o) => o.status === "pago" && o.idempotencyKey !== null);
      expect(pagos).toHaveLength(ligado ? 3 : 2);
    });

    if (ligado) {
      it("CHK_PAGAMENTO_DUPLICADO sozinho na sessão: o clique duplo paga duas vezes, com o UMAVEZ nos dois", async () => {
        // Sem os outros bugs do pacote (o CHK_UMAVEZ_REUTILIZAVEL, o CHK_STATUS_201_VIRA_200...): a duplicata
        // pula as conferências do carrinho por conta própria.
        const b = await login(server, "checkout_bug_user");
        await prisma.testSession.update({
          where: { id: b.sessionId },
          data: { activeBugs: ["CHK_PAGAMENTO_DUPLICADO"] },
        });
        const bug = cliente(b.accessToken, b.sessionId);
        await bug.add(VALE);
        expect((await bug.pagar()).status).toBe(201);
        await bug.add(ESTRELA);
        expect((await bug.coupon("UMAVEZ")).status).toBe(200);
        // Clique duplo: os dois envios levam o mesmo corpo (o total que a tela mostrou), com chaves diferentes.
        const total = (await bug.cart()).body.total as number;
        expect(total).toBe(85);
        const envio = () =>
          request(server)
            .post("/api/checkout")
            .set("Authorization", `Bearer ${b.accessToken}`)
            .set("Idempotency-Key", randomUUID())
            .send({
              comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@exemplo.test" },
              pagamento: {
                tipo: "cartao",
                numero: "4111 1111 1111 1111",
                nome: "ANA TESTE",
                validade: "12/30",
                cvv: "123",
                parcelas: 1,
              },
              total_esperado: total,
            });
        const b1 = await envio();
        const b2 = await envio();
        expect(b1.status, b1.text).toBe(201);
        expect(b2.status, b2.text).toBe(201);
        expect(b2.body.id).not.toBe(b1.body.id);
        expect(b2.body).toMatchObject({ status: "pago", cupom: "UMAVEZ", total: 85, itens: b1.body.itens });
        // Fora da janela, um 3º envio acha o carrinho vazio.
        relogio.t += 3001;
        const b3 = await envio();
        expect(b3.status).toBe(409);
        expect(b3.body.detail).toBe("Seu carrinho está vazio.");
      });
    }

    it(`CHK_PAGAMENTO_DUPLICADO ${ligado ? "ligado" : "desligado"}: depois de 3 s o carrinho esvazia`, async () => {
      const { bug } = await usuarios();
      await bug.add(VALE);
      await bug.pagar();
      await bug.add(NOITE);
      expect((await bug.pagar()).status).toBe(criado);
      relogio.t += 2999;
      expect((await bug.cart()).body.quantidade).toBe(ligado ? 1 : 0);
      relogio.t += 2;
      expect((await bug.cart()).body).toMatchObject({ quantidade: 0, cupom: null });
      const s = await prisma.testSession.findUniqueOrThrow({ where: { id: bug.sessionId } });
      expect(s.cartHoldUntil).toBeNull();
      const r = await bug.pagar();
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Seu carrinho está vazio.");

      // O duplicado não conta: a 3ª compra é ímpar e esvazia na hora; a 4ª retém de novo.
      await bug.add(ULTIMO);
      await bug.pagar();
      expect((await bug.cart()).body.quantidade).toBe(0);
      await bug.add(DRIFT);
      await bug.pagar();
      expect((await bug.cart()).body.quantidade).toBe(ligado ? 1 : 0);
    });

    it(`CHK_PAGAMENTO_DUPLICADO ${ligado ? "ligado" : "desligado"}: adicionar depois da janela libera o retido`, async () => {
      const { bug } = await usuarios();
      await bug.add(VALE);
      await bug.pagar();
      await bug.add(ESTRELA);
      expect((await bug.pagar()).status).toBe(criado);
      relogio.t += 3001;
      // Sem GET antes: a adição já acha o carrinho retido vencido liberado.
      const a = await bug.add(NOITE);
      expect(a.status, a.text).toBe(201);
      expect((a.body as Cart).itens.map((i) => i.jogo_id)).toEqual([NOITE]);
      const s = await prisma.testSession.findUniqueOrThrow({ where: { id: bug.sessionId } });
      expect(s.cartHoldUntil).toBeNull();
      // O jogo retido já está na biblioteca (não "no carrinho"). Com o CHK_ACEITA_JOGO_COMPRADO, entra.
      const b = await bug.add(ESTRELA);
      if (ligado) {
        expect(b.status).toBe(201);
        expect((b.body as Cart).itens.map((i) => i.jogo_id)).toEqual([NOITE, ESTRELA]);
      } else {
        expect(b.status).toBe(409);
        expect(b.body.detail).toBe("Você já tem este jogo.");
      }
    });

    it(`CHK_PAGAMENTO_DUPLICADO ${ligado ? "ligado" : "desligado"}: Pix e recusado não duplicam`, async () => {
      const { bug } = await usuarios();
      await bug.add(VALE);
      await bug.pagar();
      // 2ª compra por Pix: o carrinho esvazia na hora e o 2º envio dá 409.
      await bug.add(NOITE);
      const p = await bug.pix();
      expect(p.status).toBe(criado);
      expect(p.body.status).toBe("aguardando_pagamento");
      const p2 = await bug.pix();
      expect(p2.status).toBe(409);
      expect(p2.body.detail).toBe("Seu carrinho está vazio.");

      // 2ª compra por cartão (o Pix não contou): retida; o 2º envio recusado ou por Pix não duplica.
      await bug.add(ULTIMO);
      expect((await bug.pagar()).status).toBe(criado);
      const recusado = await bug.pagar({ numero: "4000 0000 0000 0002" });
      expect(recusado.status).toBe(409);
      expect(recusado.body.detail).toBe("Seu carrinho está vazio.");
      const pix = await bug.pix();
      expect(pix.status).toBe(409);
      expect((await bug.pedidos()).filter((o) => o.idempotencyKey !== null)).toHaveLength(3);
    });
  });
}

suite("bugs do checkout ligados (checkout_bug_user)", {}, true);
suite("bugs do checkout com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
