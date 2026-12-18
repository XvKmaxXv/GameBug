import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CleanupService } from "../../src/accounts/cleanup.service";
import { ENV } from "../../src/config/env.module";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const DIA = 86400_000;

describe("limpeza de contas pendentes e e-mails antigos", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("pendente com 8 dias some; ativa com 8 dias fica; pendente com 6 dias fica", async () => {
    const agora = new Date();
    const conta = (email: string, status: "pendente" | "ativa", dias: number) =>
      prisma.account.create({
        data: {
          email,
          name: "X",
          passwordHash: "h",
          status,
          activeBugs: [],
          createdAt: new Date(agora.getTime() - dias * DIA),
        },
      });
    await conta("velha-pendente@exemplo.test", "pendente", 8);
    await conta("velha-ativa@exemplo.test", "ativa", 8);
    await conta("nova-pendente@exemplo.test", "pendente", 6);
    const email = (to: string, dias: number) =>
      prisma.inboxMessage.create({
        data: {
          to,
          toLower: to,
          subject: "s",
          bodyText: "t",
          bodyHtml: "h",
          links: [],
          sentAt: agora,
          createdAt: new Date(agora.getTime() - dias * DIA),
        },
      });
    await email("velho@exemplo.test", 8);
    await email("novo@exemplo.test", 6);

    await app.get(CleanupService).run(agora);

    expect((await prisma.account.findMany()).map((a) => a.email).sort()).toEqual([
      "nova-pendente@exemplo.test",
      "velha-ativa@exemplo.test",
    ]);
    expect((await prisma.inboxMessage.findMany()).map((m) => m.to)).toEqual(["novo@exemplo.test"]);
  });

  it("sessão com 8 dias some com os dados; com 6 dias fica; conta fica", async () => {
    const agora = new Date();
    const conta = await prisma.account.create({
      data: { email: "dona@exemplo.test", name: "Dona", passwordHash: "h", status: "ativa", activeBugs: [] },
    });
    const sessao = (dias: number) =>
      prisma.testSession.create({
        data: {
          username: "qa_user",
          activeBugs: [],
          nonce: "0123456789abcdef",
          accountId: conta.id,
          lastSeenAt: new Date(agora.getTime() - dias * DIA),
        },
      });
    const velha = await sessao(8);
    const nova = await sessao(6);

    // Sessão real do qa_user, com carrinho e pedidos (estado inicial), parada há 8 dias.
    const server = app.getHttpServer();
    const qa = await login(server, "qa_user");
    const auth = { Authorization: `Bearer ${qa.accessToken}` };
    await request(server).get("/api/orders").set(auth);
    await request(server).post("/api/cart/items").set(auth).send({ jogo_id: 3 });
    const doQa = { where: { sessionId: qa.sessionId } };
    expect(await prisma.cartItem.count(doQa)).toBeGreaterThan(0);
    expect(await prisma.order.count(doQa)).toBeGreaterThan(0);
    await prisma.testSession.update({
      where: { id: qa.sessionId },
      data: { lastSeenAt: new Date(agora.getTime() - 8 * DIA) },
    });
    await prisma.cartItem.create({
      data: { sessionId: velha.id, gameId: 3, addedAt: agora },
    });
    // A sessão de 6 dias também tem dados: eles precisam sobreviver.
    await prisma.cartItem.create({ data: { sessionId: nova.id, gameId: 5, addedAt: agora } });
    await prisma.wishlistItem.create({
      data: { sessionId: nova.id, gameId: 8, posicao: 1, adicionadoEm: agora },
    });

    const r = await app.get(CleanupService).run(agora);

    expect(r.sessoes).toBe(2);
    expect((await prisma.testSession.findMany()).map((s) => s.id)).toEqual([nova.id]);
    expect(await prisma.account.count({ where: { id: conta.id } })).toBe(1);
    expect((await prisma.cartItem.findMany()).map((i) => [i.sessionId, i.gameId])).toEqual([[nova.id, 5]]);
    expect((await prisma.wishlistItem.findMany()).map((i) => [i.sessionId, i.gameId])).toEqual([
      [nova.id, 8],
    ]);
    expect(await prisma.order.count()).toBe(0);
  });

  it("tokens de renovação: usados há mais de 1 dia e os de sessão vencida há mais de 1 dia somem", async () => {
    const agora = new Date();
    const env = app.get<{ SESSION_MAX_HOURS: number }>(ENV);
    const sessao = (startedAt: Date) =>
      prisma.testSession.create({
        data: {
          username: "qa_user",
          activeBugs: [],
          nonce: "0123456789abcdef",
          lastSeenAt: agora,
          startedAt,
        },
      });
    const viva = await sessao(agora);
    // Vencida (duração máxima) há 1 dia e 1 minuto; a outra, há só 23 horas.
    const vencida = await sessao(new Date(agora.getTime() - env.SESSION_MAX_HOURS * 3600_000 - DIA - 60_000));
    const vencidaHaPouco = await sessao(
      new Date(agora.getTime() - env.SESSION_MAX_HOURS * 3600_000 - 23 * 3600_000),
    );
    const token = (nome: string, sessionId: string, usedAt: Date | null) =>
      prisma.refreshToken.create({ data: { sessionId, tokenHash: nome, usedAt } });
    await token("usado-ha-2-dias", viva.id, new Date(agora.getTime() - 2 * DIA));
    await token("usado-ha-1-hora", viva.id, new Date(agora.getTime() - 3600_000));
    await token("atual", viva.id, null);
    await token("da-vencida", vencida.id, null);
    await token("da-vencida-ha-pouco", vencidaHaPouco.id, null);

    const r = await app.get(CleanupService).run(agora);

    expect(r.tokens).toBe(2);
    expect((await prisma.refreshToken.findMany()).map((t) => t.tokenHash).sort()).toEqual([
      "atual",
      "da-vencida-ha-pouco",
      "usado-ha-1-hora",
    ]);
  });
});
