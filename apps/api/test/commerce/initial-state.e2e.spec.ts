import type { INestApplication } from "@nestjs/common";
import { libraryItemSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { INITIAL_LIBRARY_SLUGS } from "../../src/commerce/initial-state";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const DIA = 86_400_000;

describe("estado inicial da compra e biblioteca", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  const biblioteca = (token?: string) => {
    const r = request(server).get("/api/library");
    return token ? r.set("Authorization", `Bearer ${token}`) : r;
  };

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("qa_user começa com os 2 jogos e 2 pedidos pagos", async () => {
    const qa = await login(server, "qa_user");
    const r = await biblioteca(qa.accessToken);
    expect(r.status).toBe(200);
    for (const i of r.body) expect(libraryItemSchema.safeParse(i).success).toBe(true);
    // Da compra mais nova para a mais antiga: GB-0002 (10 dias antes) e GB-0001 (30 dias antes).
    expect((r.body as { slug: string }[]).map((i) => i.slug)).toEqual([
      INITIAL_LIBRARY_SLUGS[1],
      INITIAL_LIBRARY_SLUGS[0],
    ]);
    expect(INITIAL_LIBRARY_SLUGS).toEqual(["torres-de-cristal", "arena-de-gelo"]);
    expect(r.body[0]).toMatchObject({ nome: "Arena de Gelo" });

    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(session.commerceInitAt).not.toBeNull();
    expect(session.orderSeq).toBe(2);
    const comprado = (r.body as { comprado_em: string }[]).map((i) => Date.parse(i.comprado_em));
    expect(comprado).toEqual([
      session.startedAt.getTime() - 10 * DIA,
      session.startedAt.getTime() - 30 * DIA,
    ]);

    const pedidos = await prisma.order.findMany({
      where: { sessionId: qa.sessionId },
      include: { items: { include: { game: true } } },
      orderBy: { numero: "asc" },
    });
    expect(pedidos).toHaveLength(2);
    expect(pedidos.map((p) => p.numero)).toEqual(["GB-0001", "GB-0002"]);
    for (const [i, p] of pedidos.entries()) {
      expect(p).toMatchObject({
        status: "pago",
        pagamentoTipo: "cartao",
        cartaoFinal: "1111",
        parcelas: 1,
        cupom: null,
        descontoCentavos: 0,
      });
      expect(p.items).toHaveLength(1);
      expect(p.items[0]!.game.slug).toBe(INITIAL_LIBRARY_SLUGS[i]);
      expect(p.items[0]!.precoPagoCentavos).toBe(p.items[0]!.game.precoCentavos);
      expect(p.items[0]!.precoOriginalCentavos).toBe(p.items[0]!.game.precoCentavos);
      expect(p.subtotalCentavos).toBe(p.items[0]!.game.precoCentavos);
      expect(p.totalCentavos).toBe(p.subtotalCentavos);
    }
    expect(pedidos[0]!.createdAt.getTime()).toBe(session.startedAt.getTime() - 30 * DIA);

    // A 2ª leitura não recria nada.
    expect((await biblioteca(qa.accessToken)).body).toHaveLength(2);
    expect(await prisma.order.count({ where: { sessionId: qa.sessionId } })).toBe(2);
  });

  it("conta do cadastro começa vazia", async () => {
    await prisma.account.create({
      data: {
        email: "ana@exemplo.test",
        name: "Ana Teste",
        passwordHash: await hashPassword("segredo123"),
        status: "ativa",
        activeBugs: [],
      },
    });
    const ana = await login(server, "ana@exemplo.test", { senha: "segredo123" });
    const r = await biblioteca(ana.accessToken);
    expect(r.status).toBe(200);
    expect(r.body).toEqual([]);
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: ana.sessionId } });
    expect(session.commerceInitAt).not.toBeNull();
    expect(session.orderSeq).toBe(0);
    expect(await prisma.order.count({ where: { sessionId: ana.sessionId } })).toBe(0);
  });

  it("duas chamadas simultâneas à 1ª leitura não duplicam o estado inicial", async () => {
    const qa = await login(server, "qa_user");
    const rs = await Promise.all([1, 2, 3, 4].map(() => biblioteca(qa.accessToken)));
    for (const r of rs) {
      expect(r.status).toBe(200);
      expect(r.body).toHaveLength(2);
    }
    expect(await prisma.order.count({ where: { sessionId: qa.sessionId } })).toBe(2);
    expect(await prisma.libraryEntry.count({ where: { sessionId: qa.sessionId } })).toBe(2);
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(session.orderSeq).toBe(2);
  });

  it("reset volta ao estado inicial", async () => {
    const qa = await login(server, "qa_user");
    await biblioteca(qa.accessToken);
    const sid = qa.sessionId;
    const jogo = await prisma.game.findUniqueOrThrow({ where: { slug: "estrela-de-ferro" } });

    // Estado "sujo": carrinho, pedido extra pago (com biblioteca), uso de cupom e contadores.
    await prisma.cartItem.create({ data: { sessionId: sid, gameId: jogo.id, addedAt: new Date() } });
    const extra = await prisma.order.create({
      data: {
        sessionId: sid,
        numero: "GB-0003",
        status: "pago",
        createdAt: new Date(),
        subtotalCentavos: jogo.precoCentavos,
        cupom: "UMAVEZ",
        descontoCentavos: 500,
        totalCentavos: jogo.precoCentavos - 500,
        pagamentoTipo: "cartao",
        cartaoFinal: "1111",
        parcelas: 1,
        compradorNome: "Ana Teste",
        compradorEmail: "ana@exemplo.test",
        idempotencyKey: "chave-1",
        items: {
          create: [
            {
              gameId: jogo.id,
              precoPagoCentavos: jogo.precoCentavos,
              precoOriginalCentavos: jogo.precoCentavos,
            },
          ],
        },
      },
    });
    await prisma.libraryEntry.create({
      data: { sessionId: sid, gameId: jogo.id, compradoEm: new Date(), orderId: extra.id },
    });
    await prisma.couponUse.create({ data: { sessionId: sid, codigo: "UMAVEZ", orderId: extra.id } });
    await prisma.testSession.update({
      where: { id: sid },
      data: { cartCoupon: "BEMVINDO10", orderSeq: 3, cardOrdersPaid: 4, cartHoldUntil: new Date() },
    });

    const reset = await request(server)
      .post("/api/test/reset")
      .set("Authorization", `Bearer ${qa.accessToken}`);
    expect(reset.status).toBe(200);

    const limpa = await prisma.testSession.findUniqueOrThrow({ where: { id: sid } });
    expect(limpa).toMatchObject({
      cartCoupon: null,
      commerceInitAt: null,
      orderSeq: 0,
      cardOrdersPaid: 0,
      cartHoldUntil: null,
    });
    expect(await prisma.cartItem.count({ where: { sessionId: sid } })).toBe(0);
    expect(await prisma.couponUse.count({ where: { sessionId: sid } })).toBe(0);
    expect(await prisma.order.count({ where: { sessionId: sid } })).toBe(0);

    // A próxima leitura reinicializa: 2 jogos, 2 pedidos, numeração seguindo de GB-0002.
    const r = await biblioteca(qa.accessToken);
    expect((r.body as { slug: string }[]).map((i) => i.slug).sort()).toEqual(
      [...INITIAL_LIBRARY_SLUGS].sort(),
    );
    const pedidos = await prisma.order.findMany({ where: { sessionId: sid }, orderBy: { numero: "asc" } });
    expect(pedidos.map((p) => p.numero)).toEqual(["GB-0001", "GB-0002"]);
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: sid } });
    expect(depois.orderSeq).toBe(2);
    expect(await prisma.cartItem.count({ where: { sessionId: sid } })).toBe(0);
    expect(await prisma.couponUse.count({ where: { sessionId: sid } })).toBe(0);
  });

  it("sem login → 401", async () => {
    const r = await biblioteca();
    expect(r.status).toBe(401);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
  });
});
