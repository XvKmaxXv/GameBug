import type { INestApplication } from "@nestjs/common";
import { libraryItemSchema, rentalSchema } from "@gamebug/shared";
import { addDays, brasiliaDay, brasiliaMidnight, rentalCoverage } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { INITIAL_LIBRARY_SLUGS, INITIAL_RENTAL_SLUGS } from "../../src/commerce/initial-state";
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

  it("qa_user começa com 2 comprados, 2 aluguéis (expirado e ativo) e 3 pedidos", async () => {
    const qa = await login(server, "qa_user");
    const r = await biblioteca(qa.accessToken);
    expect(r.status).toBe(200);
    for (const i of r.body.comprados) expect(libraryItemSchema.safeParse(i).success).toBe(true);
    for (const i of r.body.alugados) expect(rentalSchema.safeParse(i).success).toBe(true);
    // Da compra mais nova para a mais antiga: GB-0002 (10 dias antes) e GB-0001 (30 dias antes).
    expect((r.body.comprados as { slug: string }[]).map((i) => i.slug)).toEqual([
      INITIAL_LIBRARY_SLUGS[1],
      INITIAL_LIBRARY_SLUGS[0],
    ]);
    expect(INITIAL_LIBRARY_SLUGS).toEqual(["torres-de-cristal", "arena-de-gelo"]);
    expect(r.body.comprados[0]).toMatchObject({ nome: "Arena de Gelo" });

    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(session.commerceInitAt).not.toBeNull();
    expect(session.orderSeq).toBe(3);
    const comprado = (r.body.comprados as { comprado_em: string }[]).map((i) => Date.parse(i.comprado_em));
    expect(comprado).toEqual([
      session.startedAt.getTime() - 10 * DIA,
      session.startedAt.getTime() - 30 * DIA,
    ]);

    const pedidos = await prisma.order.findMany({
      where: { sessionId: qa.sessionId },
      include: { items: { include: { game: true } } },
      orderBy: { numero: "asc" },
    });
    expect(pedidos).toHaveLength(3);
    expect(pedidos.map((p) => p.numero)).toEqual(["GB-0001", "GB-0002", "GB-0003"]);
    for (const [i, p] of pedidos.slice(0, 2).entries()) {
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

    // GB-0003: os 2 aluguéis, pagos há 5 dias às 12:00 de Brasília.
    const hoje = brasiliaDay(new Date());
    const inicio = addDays(hoje, -5);
    const g3 = pedidos[2]!;
    expect(g3).toMatchObject({ status: "pago", cartaoFinal: "1111", parcelas: 1, cupom: null });
    expect(g3.createdAt.getTime()).toBe(brasiliaMidnight(inicio).getTime() + 12 * 3_600_000);
    const itens = [...g3.items].sort((a, b) => a.dias! - b.dias!);
    expect(itens.map((i) => [i.game.slug, i.tipo, i.dias, i.inicio])).toEqual([
      [INITIAL_RENTAL_SLUGS[0], "aluguel", 3, inicio],
      [INITIAL_RENTAL_SLUGS[1], "aluguel", 7, inicio],
    ]);
    expect(itens[0]!.precoPagoCentavos).toBe(itens[0]!.game.aluguel3Centavos);
    expect(itens[1]!.precoPagoCentavos).toBe(itens[1]!.game.aluguel7Centavos);
    expect(g3.totalCentavos).toBe(itens[0]!.precoPagoCentavos + itens[1]!.precoPagoCentavos);
    expect(itens[0]!.ultimoDia).toBe(addDays(inicio, 2));

    const alugados = r.body.alugados as {
      slug: string;
      status: string;
      dias_restantes: number;
      pedidos: { numero: string; tipo: string; dias: number }[];
    }[];
    expect(alugados.map((a) => [a.slug, a.status, a.dias_restantes])).toEqual([
      [INITIAL_RENTAL_SLUGS[1], "ativo", 2],
      [INITIAL_RENTAL_SLUGS[0], "expirado", 0],
    ]);
    expect(alugados[0]!.pedidos).toEqual([{ id: g3.id, numero: "GB-0003", tipo: "aluguel", dias: 7 }]);
    expect(await prisma.rental.count({ where: { sessionId: qa.sessionId } })).toBe(2);
    expect(await prisma.rentalOrder.count()).toBe(2);

    // A 2ª leitura não recria nada.
    expect((await biblioteca(qa.accessToken)).body.comprados).toHaveLength(2);
    expect(await prisma.order.count({ where: { sessionId: qa.sessionId } })).toBe(3);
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
    expect(r.body).toEqual({ comprados: [], alugados: [], do_plano: { acesso: false, jogos: [] } });
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: ana.sessionId } });
    expect(session.commerceInitAt).not.toBeNull();
    expect(session.orderSeq).toBe(0);
    expect(await prisma.order.count({ where: { sessionId: ana.sessionId } })).toBe(0);
    expect(await prisma.rental.count({ where: { sessionId: ana.sessionId } })).toBe(0);
  });

  it("4 chamadas simultâneas à 1ª leitura não duplicam o estado inicial (pedidos, aluguéis, biblioteca)", async () => {
    const qa = await login(server, "qa_user");
    const rs = await Promise.all([1, 2, 3, 4].map(() => biblioteca(qa.accessToken)));
    for (const r of rs) {
      expect(r.status).toBe(200);
      expect(r.body.comprados).toHaveLength(2);
      expect(r.body.alugados).toHaveLength(2);
    }
    expect(await prisma.order.count({ where: { sessionId: qa.sessionId } })).toBe(3);
    expect(await prisma.rental.count({ where: { sessionId: qa.sessionId } })).toBe(2);
    expect(await prisma.rentalOrder.count()).toBe(2);
    expect(await prisma.libraryEntry.count({ where: { sessionId: qa.sessionId } })).toBe(2);
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
    expect(session.orderSeq).toBe(3);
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
        numero: "GB-0004",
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
    // Um aluguel novo, uma renovação (2º RentalOrder do aluguel inicial) e um aluguel encerrado.
    const hoje = brasiliaDay(new Date());
    const novo = await prisma.rental.create({
      data: {
        sessionId: sid,
        gameId: jogo.id,
        inicio: hoje,
        comecaEm: new Date(),
        venceEm: rentalCoverage(hoje, 3).venceEm,
      },
    });
    const inicial = await prisma.rental.findFirstOrThrow({ where: { sessionId: sid, id: { not: novo.id } } });
    await prisma.rentalOrder.createMany({
      data: [
        { rentalId: novo.id, orderId: extra.id, tipo: "aluguel", dias: 3 },
        { rentalId: inicial.id, orderId: extra.id, tipo: "renovacao", dias: 7 },
      ],
    });
    await prisma.rental.create({
      data: {
        sessionId: sid,
        gameId: jogo.id,
        inicio: hoje,
        comecaEm: new Date(),
        venceEm: rentalCoverage(hoje, 7).venceEm,
        encerradoEm: new Date(),
      },
    });
    await prisma.cartItem.update({
      where: { sessionId_gameId: { sessionId: sid, gameId: jogo.id } },
      data: { tipo: "aluguel", dias: 7, inicio: hoje },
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
    expect(await prisma.rental.count({ where: { sessionId: sid } })).toBe(0);
    expect(await prisma.rentalOrder.count()).toBe(0);

    // A próxima leitura reinicializa: 2 comprados, 2 aluguéis, 3 pedidos, numeração seguindo de GB-0003.
    const r = await biblioteca(qa.accessToken);
    expect(r.body.alugados).toHaveLength(2);
    expect((r.body.comprados as { slug: string }[]).map((i) => i.slug).sort()).toEqual(
      [...INITIAL_LIBRARY_SLUGS].sort(),
    );
    const pedidos = await prisma.order.findMany({ where: { sessionId: sid }, orderBy: { numero: "asc" } });
    expect(pedidos.map((p) => p.numero)).toEqual(["GB-0001", "GB-0002", "GB-0003"]);
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: sid } });
    expect(depois.orderSeq).toBe(3);
    expect(await prisma.cartItem.count({ where: { sessionId: sid } })).toBe(0);
    expect(await prisma.couponUse.count({ where: { sessionId: sid } })).toBe(0);
  });

  it("estado inicial com o relógio avançado 10 dias antes da 1ª leitura usa o hoje do relógio", async () => {
    const qa = await login(server, "qa_user");
    await prisma.testSession.update({
      where: { id: qa.sessionId },
      data: { clockOffsetSeconds: 10 * 86400 },
    });
    const r = await biblioteca(qa.accessToken);
    const alugados = r.body.alugados as { slug: string; status: string; dias_restantes: number }[];
    expect(alugados.map((a) => [a.slug, a.status, a.dias_restantes])).toEqual([
      [INITIAL_RENTAL_SLUGS[1], "ativo", 2],
      [INITIAL_RENTAL_SLUGS[0], "expirado", 0],
    ]);
  });

  it("sem login → 401", async () => {
    const r = await biblioteca();
    expect(r.status).toBe(401);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
  });

  it("reset ao mesmo tempo que a 1ª leitura da compra não deixa a sessão travada", async () => {
    const qa = await login(server, "qa_user");
    const reset = () =>
      request(server).post("/api/test/reset").set("Authorization", `Bearer ${qa.accessToken}`);
    for (let i = 0; i < 6; i++) {
      const rs = await Promise.all([biblioteca(qa.accessToken), reset(), biblioteca(qa.accessToken)]);
      for (const r of rs) expect(r.status).toBe(200);
      // Estado coerente: sem `commerceInitAt`, não sobra nada do estado inicial.
      const s = await prisma.testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
      const entradas = await prisma.libraryEntry.count({ where: { sessionId: qa.sessionId } });
      if (s.commerceInitAt === null) expect(entradas).toBe(0);
    }
    const r = await biblioteca(qa.accessToken);
    expect(r.status).toBe(200);
    expect(r.body.comprados).toHaveLength(2);
  });
});
