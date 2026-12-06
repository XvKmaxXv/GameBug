import type { INestApplication } from "@nestjs/common";
import { planSchema, subscriptionResultSchema, subscriptionSchema } from "@gamebug/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, CARTAO_RECUSADO, brt, cliente, relogio } from "./helpers";

// Os instantes ficam no futuro (o banco não aceita deslocamento negativo do relógio): o teste de 05/12
// do brief usa 05/12/2027, com a mesma aritmética de dias.
describe("assinar (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  const entrar = async () => {
    const qa = await login(server, "qa_user");
    return { ...cliente(server, qa.accessToken), sessionId: qa.sessionId };
  };

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  afterEach(() => vi.useRealTimers());
  beforeEach(async () => truncateAll(prisma));

  it("GET /api/plans sem login: os 2 planos, sem os campos da sessão", async () => {
    const r = await cliente(server, null).plans();
    expect(r.status, r.text).toBe(200);
    expect(r.body).toEqual([
      { id: "basico", nome: "Básico", preco: 29.9, jogos_inclusos: 10, teste_gratis_dias: 7 },
      { id: "premium", nome: "Premium", preco: 49.9, jogos_inclusos: 20, teste_gratis_dias: 7 },
    ]);
    for (const p of r.body) expect(planSchema.safeParse(p).success).toBe(true);
  });

  it("GET /api/plans com login: hoje e teste_gratis_disponivel", async () => {
    const em = relogio(prisma);
    const c = await entrar();
    await em(c.sessionId, brt("2027-12-05T12:00:00"));
    const r = await c.plans();
    expect(r.status).toBe(200);
    for (const p of r.body) {
      expect(p).toMatchObject({ hoje: "2027-12-05", teste_gratis_disponivel: true });
      expect(planSchema.safeParse(p).success).toBe(true);
    }
  });

  it("GET /api/subscription sem assinatura: 404; sem login: 401", async () => {
    const c = await entrar();
    const r = await c.get();
    expect(r.status).toBe(404);
    expect(r.body.detail).toBe("Você não tem assinatura.");
    expect((await cliente(server, null).get()).status).toBe(401);
    expect((await cliente(server, null).assinar({})).status).toBe(401);
  });

  it("assinar Premium com teste grátis em 05/12 12:00: teste até 11/12, 1ª cobrança em 12/12", async () => {
    const em = relogio(prisma);
    const c = await entrar();
    await em(c.sessionId, brt("2027-12-05T12:00:00"));
    const r = await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
    expect(r.status, r.text).toBe(201);
    expect(subscriptionResultSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.cobranca).toBeNull();
    expect(r.body.assinatura).toMatchObject({
      plano: "premium",
      status: "teste",
      iniciada_em: "2027-12-05",
      teste_ate: "2027-12-11",
      periodo_inicio: "2027-12-05",
      periodo_fim: "2027-12-11",
      proxima_cobranca: { data: "2027-12-12", valor: 49.9, plano: "premium" },
      dia_ancora: 12,
      acesso_ate: null,
      downgrade_para: null,
      pendente_desde: null,
      motivo_recusa: null,
      encerrada_em: null,
      cartao: { final: "1111", validade: "12/30" },
      hoje: "2027-12-05",
    });
    const g = await c.get();
    expect(g.status).toBe(200);
    expect(g.body).toEqual(r.body.assinatura);
    expect(subscriptionSchema.safeParse(g.body).success).toBe(true);
    expect((await c.plans()).body[0].teste_gratis_disponivel).toBe(false);
    // Nunca o número inteiro nem o CVV.
    const row = await prisma.subscription.findFirstOrThrow({ where: { sessionId: c.sessionId } });
    expect(JSON.stringify(row)).not.toContain("4111111111111111");
  });

  it("assinar Básico sem teste em 31/01: ativa, período até 27/02, cobrança AS-0001", async () => {
    const em = relogio(prisma);
    const c = await entrar();
    await em(c.sessionId, brt("2027-01-31T10:00:00"));
    const r = await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO });
    expect(r.status, r.text).toBe(201);
    expect(subscriptionResultSchema.safeParse(r.body).success).toBe(true);
    expect(r.body.assinatura).toMatchObject({
      plano: "basico",
      status: "ativa",
      teste_ate: null,
      periodo_inicio: "2027-01-31",
      periodo_fim: "2027-02-27",
      proxima_cobranca: { data: "2027-02-28", valor: 29.9, plano: "basico" },
      dia_ancora: 31,
    });
    expect(r.body.cobranca).toMatchObject({
      numero: "AS-0001",
      data: brt("2027-01-31T10:00:00").toISOString(),
      tipo: "assinatura",
      plano: "basico",
      valor: 29.9,
      status: "aprovada",
      motivo: null,
      cartao_final: "1111",
    });

    const de_novo = await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO });
    expect(de_novo.status).toBe(409);
    expect(de_novo.body.detail).toBe("Você já tem uma assinatura.");
  });

  it("cartão recusado: 402 e nada é criado, nem com teste grátis", async () => {
    const c = await entrar();
    for (const teste_gratis of [false, true]) {
      const r = await c.assinar({ plano: "basico", teste_gratis, cartao: CARTAO_RECUSADO });
      expect(r.status, r.text).toBe(402);
      expect(r.body.detail).toBe("Pagamento recusado pelo emissor.");
    }
    const saldo = await c.assinar({
      plano: "basico",
      teste_gratis: false,
      cartao: { ...CARTAO, numero: "4000 0000 0000 9995" },
    });
    expect(saldo.status).toBe(402);
    expect(saldo.body.detail).toBe("Saldo insuficiente.");
    expect((await c.get()).status).toBe(404);
    expect((await c.plans()).body[0].teste_gratis_disponivel).toBe(true);
    expect(await prisma.subscriptionCharge.count()).toBe(0);
  });

  it("validação: cartão vencido 422 em cartao.validade; plano inválido 422", async () => {
    const em = relogio(prisma);
    const c = await entrar();
    await em(c.sessionId, brt("2027-12-05T12:00:00"));
    const vencido = await c.assinar({
      plano: "basico",
      teste_gratis: true,
      cartao: { ...CARTAO, validade: "11/27" },
    });
    expect(vencido.status).toBe(422);
    expect(vencido.body.errors).toEqual([{ campo: "cartao.validade", mensagem: "Cartão vencido." }]);
    // O mês atual ainda vale.
    expect(
      (await c.assinar({ plano: "basico", teste_gratis: true, cartao: { ...CARTAO, validade: "12/27" } }))
        .status,
    ).toBe(201);

    const gold = await c.assinar({ plano: "gold", teste_gratis: false, cartao: CARTAO });
    expect(gold.status).toBe(422);
    expect(gold.body.errors).toEqual([{ campo: "plano", mensagem: "Escolha o plano basico ou premium." }]);
  });

  it("teste grátis só uma vez por caixa de areia", async () => {
    const c = await entrar();
    await prisma.subscription.create({
      data: {
        sessionId: c.sessionId,
        plano: "basico",
        status: "encerrada",
        iniciadaEm: new Date(),
        periodoInicio: "2026-01-01",
        proximaCobranca: "2026-02-01",
        diaAncora: 1,
        encerradaEm: "2026-02-01",
        cartaoFinal: "1111",
        cartaoValidade: "12/30",
        cartaoRecusaRenovacao: false,
      },
    });
    expect((await c.plans()).body[1].teste_gratis_disponivel).toBe(false);
    const r = await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
    expect(r.status).toBe(409);
    expect(r.body.detail).toBe("Você já usou o teste grátis.");
    // Sem teste, assina de novo; a encerrada fica no histórico.
    const ok = await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO });
    expect(ok.status, ok.text).toBe(201);
    expect(ok.body.cobranca.numero).toBe("AS-0001");
  });

  it("dois POST simultâneos: um 201 e um 409", async () => {
    const c = await entrar();
    const body = { plano: "basico", teste_gratis: false, cartao: CARTAO };
    const rs = await Promise.all([c.assinar(body), c.assinar(body)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.subscription.count()).toBe(1);
    expect(await prisma.subscriptionCharge.count()).toBe(1);
  });
});
