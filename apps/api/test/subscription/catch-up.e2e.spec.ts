import type { INestApplication } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, CARTAO_RECUSA_RENOVACAO, brt, cliente, relogio } from "./helpers";

// Instantes no futuro (o banco não aceita deslocamento negativo do relógio), com a aritmética de dias do brief.
describe("renovação automática pelo relógio (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let em: ReturnType<typeof relogio>;

  const entrar = async () => {
    const qa = await login(server, "qa_user");
    const c = cliente(server, qa.accessToken);
    return { ...c, sessionId: qa.sessionId, ir: (local: string) => em(qa.sessionId, brt(local)) };
  };
  const cobrancas = (sessionId: string) =>
    prisma.subscriptionCharge.findMany({ where: { sessionId }, orderBy: { numero: "asc" } });

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  afterEach(() => vi.useRealTimers());
  beforeEach(async () => {
    await truncateAll(prisma);
    em = relogio(prisma);
  });

  it("teste em 05/12: às 23:59:59 de 11/12 ainda teste; às 00:00 de 12/12 cobra e fica ativa", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    expect((await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO })).status).toBe(201);

    await c.ir("2027-12-11T23:59:59");
    expect((await c.get()).body.status).toBe("teste");
    expect(await cobrancas(c.sessionId)).toHaveLength(0);

    await c.ir("2027-12-12T00:00:00");
    const r = await c.get();
    expect(r.body).toMatchObject({
      status: "ativa",
      periodo_inicio: "2027-12-12",
      periodo_fim: "2028-01-11",
      proxima_cobranca: { data: "2028-01-12", valor: 49.9, plano: "premium" },
      dia_ancora: 12,
    });
    const [cobranca] = await cobrancas(c.sessionId);
    expect(cobranca).toMatchObject({
      numero: "AS-0001",
      tipo: "renovacao",
      plano: "premium",
      valorCentavos: 4990,
      status: "aprovada",
      motivo: null,
      cartaoFinal: "1111",
    });
    expect(cobranca!.data.toISOString()).toBe("2027-12-12T03:00:00.000Z");
  });

  it("Básico em 31/01 até 01/05: cobranças em 28/02, 31/03 e 30/04, âncora 31", async () => {
    const c = await entrar();
    await c.ir("2027-01-31T10:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    await c.ir("2027-05-01T08:00:00");
    const r = await c.get();
    expect(r.body).toMatchObject({
      status: "ativa",
      periodo_inicio: "2027-04-30",
      proxima_cobranca: { data: "2027-05-31" },
      dia_ancora: 31,
    });
    const todas = await cobrancas(c.sessionId);
    expect(todas.map((x) => [x.numero, x.tipo, x.data.toISOString()])).toEqual([
      ["AS-0001", "assinatura", brt("2027-01-31T10:00:00").toISOString()],
      ["AS-0002", "renovacao", "2027-02-28T03:00:00.000Z"],
      ["AS-0003", "renovacao", "2027-03-31T03:00:00.000Z"],
      ["AS-0004", "renovacao", "2027-04-30T03:00:00.000Z"],
    ]);
  });

  it("cartão …0341: a 1ª renovação recusa (pendente) e 7 dias depois encerra", async () => {
    const c = await entrar();
    await c.ir("2027-03-10T09:00:00");
    const a = await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO_RECUSA_RENOVACAO });
    expect(a.status, a.text).toBe(201);
    expect(a.body.cobranca.status).toBe("aprovada");

    await c.ir("2027-04-10T00:00:00");
    const p = await c.get();
    expect(p.body).toMatchObject({
      status: "pendente",
      pendente_desde: "2027-04-10",
      motivo_recusa: "Pagamento recusado pelo emissor.",
      proxima_cobranca: null,
      periodo_inicio: "2027-03-10",
      periodo_fim: "2027-04-09",
    });
    const [, recusada] = await cobrancas(c.sessionId);
    expect(recusada).toMatchObject({
      numero: "AS-0002",
      tipo: "renovacao",
      status: "recusada",
      motivo: "Pagamento recusado pelo emissor.",
      cartaoFinal: "0341",
    });

    await c.ir("2027-04-16T23:59:59");
    expect((await c.get()).body.status).toBe("pendente");
    await c.ir("2027-04-17T00:00:00");
    const e = await c.get();
    expect(e.body).toMatchObject({ status: "encerrada", encerrada_em: "2027-04-17", proxima_cobranca: null });
    expect(await cobrancas(c.sessionId)).toHaveLength(2);
    const linha = await prisma.subscription.findFirstOrThrow({ where: { sessionId: c.sessionId } });
    expect(linha).toMatchObject({ pendenteDesde: null, motivoRecusa: null });
  });

  it("cartão com validade 12/27 salvo em dezembro: a renovação de janeiro recusa com Cartão vencido.", async () => {
    const c = await entrar();
    await c.ir("2027-12-15T09:00:00");
    const a = await c.assinar({
      plano: "premium",
      teste_gratis: false,
      cartao: { ...CARTAO, validade: "12/27" },
    });
    expect(a.status, a.text).toBe(201);
    await c.ir("2028-01-15T00:00:00");
    const r = await c.get();
    expect(r.body).toMatchObject({ status: "pendente", motivo_recusa: "Cartão vencido." });
    const [, recusada] = await cobrancas(c.sessionId);
    expect(recusada).toMatchObject({ status: "recusada", motivo: "Cartão vencido." });
  });

  it("GET /api/subscription e GET /api/plans simultâneos depois de 1 mês: uma cobrança só", async () => {
    const c = await entrar();
    await c.ir("2027-02-10T09:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    await c.ir("2027-03-11T09:00:00");
    const rs = await Promise.all([c.get(), c.plans(), c.get(), c.plans()]);
    for (const r of rs) expect(r.status, r.text).toBe(200);
    expect((await cobrancas(c.sessionId)).map((x) => x.tipo)).toEqual(["assinatura", "renovacao"]);
  });

  it("avanço de quase 10 anos: as 118 renovações cabem numa leitura só (sem estourar o tempo da transação)", async () => {
    const c = await entrar();
    await c.ir("2027-01-10T09:00:00");
    const a = await c.assinar({
      plano: "basico",
      teste_gratis: false,
      cartao: { ...CARTAO, validade: "12/45" },
    });
    expect(a.status, a.text).toBe(201);
    await c.ir("2036-11-15T09:00:00");
    const r = await c.get();
    expect(r.status, r.text).toBe(200);
    expect(r.body).toMatchObject({ status: "ativa", periodo_inicio: "2036-11-10" });
    expect(await cobrancas(c.sessionId)).toHaveLength(119);
  }, 60_000);

  it("reset: apaga assinatura e cobranças e devolve o teste grátis", async () => {
    const c = await entrar();
    await c.ir("2027-02-10T09:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    await c.ir("2027-03-11T09:00:00");
    expect((await c.get()).body.status).toBe("ativa");
    expect(await cobrancas(c.sessionId)).toHaveLength(2);

    expect((await c.reset()).status).toBe(200);
    expect((await c.get()).status).toBe(404);
    expect((await c.plans()).body[0].teste_gratis_disponivel).toBe(true);
    const n = await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO });
    expect(n.status, n.text).toBe(201);
    expect(n.body.cobranca.numero).toBe("AS-0001");
  });
});
