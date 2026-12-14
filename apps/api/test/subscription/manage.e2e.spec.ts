import type { INestApplication } from "@nestjs/common";
import type { Charge } from "@gamebug/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, CARTAO_RECUSADO, CARTAO_RECUSA_RENOVACAO, brt, cliente, relogio } from "./helpers";

// Instantes no futuro (o banco não aceita deslocamento negativo do relógio), com a aritmética de dias do brief
// deslocada um ano para frente.
describe("mudar de plano, cancelar, reativar, cartão, pagar agora e histórico (qa_user)", () => {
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
  type C = Awaited<ReturnType<typeof entrar>>;
  const assinar = async (c: C, plano: string, cartao: object = CARTAO, teste_gratis = false) => {
    const r = await c.assinar({ plano, teste_gratis, cartao });
    expect(r.status, r.text).toBe(201);
    return r;
  };
  /** Premium em 10/03/2027 com o `…0341`: a renovação de 10/04 recusa (pendente). */
  const pendente = async (c: C, comDowngrade = false) => {
    await c.ir("2027-03-10T09:00:00");
    await assinar(c, "premium", CARTAO_RECUSA_RENOVACAO);
    if (comDowngrade) expect((await c.mudar("basico")).status).toBe(200);
    await c.ir("2027-04-10T08:00:00");
    const r = await c.get();
    expect(r.body.status).toBe("pendente");
    return r;
  };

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

  describe("upgrade", () => {
    it("Básico em 01/12, upgrade em 22/12 (10 de 31 dias): cobra 6.45 e a próxima já é do Premium", async () => {
      const c = await entrar();
      await c.ir("2027-12-01T10:00:00");
      await assinar(c, "basico");
      await c.ir("2027-12-22T15:00:00");
      const r = await c.mudar("premium");
      expect(r.status, r.text).toBe(200);
      expect(r.body.assinatura).toMatchObject({
        plano: "premium",
        status: "ativa",
        periodo_inicio: "2027-12-01",
        proxima_cobranca: { data: "2028-01-01", valor: 49.9, plano: "premium" },
        dia_ancora: 1,
        hoje: "2027-12-22",
      });
      expect(r.body.cobranca).toMatchObject({
        numero: "AS-0002",
        tipo: "upgrade",
        plano: "premium",
        valor: 6.45,
        status: "aprovada",
        motivo: null,
        cartao_final: "1111",
        data: brt("2027-12-22T15:00:00").toISOString(),
      });
      expect((await c.get()).body.plano).toBe("premium");
    });

    it("cobra o cartão salvo com a regra de assinar: o …0341 aprova", async () => {
      const c = await entrar();
      await c.ir("2027-12-01T10:00:00");
      await assinar(c, "basico", CARTAO_RECUSA_RENOVACAO);
      await c.ir("2027-12-22T15:00:00");
      const r = await c.mudar("premium");
      expect(r.status, r.text).toBe(200);
      expect(r.body.cobranca).toMatchObject({ status: "aprovada", valor: 6.45, cartao_final: "0341" });
    });

    it("cartão salvo vencido (12/27, upgrade em 01/01/2028) → 402 Cartão vencido. e nada muda", async () => {
      const c = await entrar();
      await c.ir("2027-12-02T10:00:00");
      await assinar(c, "basico", { ...CARTAO, validade: "12/27" });
      await c.ir("2028-01-01T10:00:00");
      const r = await c.mudar("premium");
      expect(r.status).toBe(402);
      expect(r.body.detail).toBe("Cartão vencido.");
      const g = await c.get();
      expect(g.body).toMatchObject({
        plano: "basico",
        status: "ativa",
        proxima_cobranca: { plano: "basico" },
      });
      expect(await cobrancas(c.sessionId)).toHaveLength(1);
    });

    it("no teste: troca o plano na hora, sem cobrança, e o fim do teste não muda", async () => {
      const c = await entrar();
      await c.ir("2027-12-05T12:00:00");
      await assinar(c, "basico", CARTAO, true);
      await c.ir("2027-12-07T12:00:00");
      const r = await c.mudar("premium");
      expect(r.status, r.text).toBe(200);
      expect(r.body.cobranca).toBeNull();
      expect(r.body.assinatura).toMatchObject({
        plano: "premium",
        status: "teste",
        teste_ate: "2027-12-11",
        proxima_cobranca: { data: "2027-12-12", valor: 49.9, plano: "premium" },
      });
      expect(await cobrancas(c.sessionId)).toHaveLength(0);
    });
  });

  describe("downgrade", () => {
    it("Premium ativa: agenda; pedir Premium desfaz; agendado de novo, vale na próxima cobrança", async () => {
      const c = await entrar();
      await c.ir("2027-03-10T09:00:00");
      await assinar(c, "premium");
      await c.ir("2027-03-15T09:00:00");
      const d = await c.mudar("basico");
      expect(d.status, d.text).toBe(200);
      expect(d.body.cobranca).toBeNull();
      expect(d.body.assinatura).toMatchObject({
        plano: "premium",
        downgrade_para: "basico",
        proxima_cobranca: { data: "2027-04-10", valor: 29.9, plano: "basico" },
      });

      const desfaz = await c.mudar("premium");
      expect(desfaz.status, desfaz.text).toBe(200);
      expect(desfaz.body.cobranca).toBeNull();
      expect(desfaz.body.assinatura).toMatchObject({
        plano: "premium",
        downgrade_para: null,
        proxima_cobranca: { valor: 49.9, plano: "premium" },
      });

      expect((await c.mudar("basico")).status).toBe(200);
      // Pedir o Básico de novo com o downgrade já agendado: 200, nada muda.
      const repete = await c.mudar("basico");
      expect(repete.status, repete.text).toBe(200);
      expect(repete.body.cobranca).toBeNull();
      expect(repete.body.assinatura).toMatchObject({ plano: "premium", downgrade_para: "basico" });
      expect(await cobrancas(c.sessionId)).toHaveLength(1);
      await c.ir("2027-04-10T00:00:00");
      const g = await c.get();
      expect(g.body).toMatchObject({ plano: "basico", status: "ativa", downgrade_para: null });
      const todas = await cobrancas(c.sessionId);
      expect(todas).toHaveLength(2);
      expect(todas[1]).toMatchObject({ tipo: "renovacao", plano: "basico", valorCentavos: 2990 });
    });

    it("no teste: vale na hora", async () => {
      const c = await entrar();
      await c.ir("2027-12-05T12:00:00");
      await assinar(c, "premium", CARTAO, true);
      const r = await c.mudar("basico");
      expect(r.status, r.text).toBe(200);
      expect(r.body.assinatura).toMatchObject({ plano: "basico", status: "teste", downgrade_para: null });
    });

    it("Premium com …0341 e downgrade agendado: pendente no Básico; PATCH 409; trocar o cartão paga 29.9", async () => {
      const c = await entrar();
      const p = await pendente(c, true);
      expect(p.body).toMatchObject({ plano: "basico", downgrade_para: null, pendente_desde: "2027-04-10" });
      const [, recusada] = await cobrancas(c.sessionId);
      expect(recusada).toMatchObject({ status: "recusada", plano: "basico", valorCentavos: 2990 });

      const m = await c.mudar("premium");
      expect(m.status).toBe(409);
      expect(m.body.detail).toBe("Pague a cobrança pendente antes de mudar de plano.");

      const r = await c.cartao(CARTAO);
      expect(r.status, r.text).toBe(200);
      expect(r.body.assinatura).toMatchObject({
        plano: "basico",
        status: "ativa",
        periodo_inicio: "2027-04-10",
        periodo_fim: "2027-05-09",
        proxima_cobranca: { data: "2027-05-10", valor: 29.9, plano: "basico" },
        dia_ancora: 10,
        pendente_desde: null,
        motivo_recusa: null,
        cartao: { final: "1111", validade: "12/30" },
      });
      expect(r.body.cobranca).toMatchObject({
        numero: "AS-0003",
        tipo: "pendencia",
        plano: "basico",
        valor: 29.9,
        status: "aprovada",
        cartao_final: "1111",
      });
    });
  });

  it("mesmo plano → 409; em cancelada → 409", async () => {
    const c = await entrar();
    await assinar(c, "basico");
    const m = await c.mudar("basico");
    expect(m.status).toBe(409);
    expect(m.body.detail).toBe("Você já está neste plano.");
    expect((await c.cancelar()).status).toBe(200);
    const r = await c.mudar("premium");
    expect(r.status).toBe(409);
    expect(r.body.detail).toBe("Reative a assinatura antes de mudar de plano.");
  });

  it("sem assinatura → 404 nas rotas; plano inválido → 422", async () => {
    const c = await entrar();
    for (const r of [await c.mudar("premium"), await c.cancelar(), await c.reativar(), await c.pagar()]) {
      expect(r.status).toBe(404);
      expect(r.body.detail).toBe("Você não tem assinatura.");
    }
    const card = await c.cartao(CARTAO);
    expect(card.status).toBe(404);
    expect(card.body.detail).toBe("Você não tem assinatura.");
    const charges = await c.cobrancas();
    expect(charges.status).toBe(200);
    expect(charges.body).toEqual([]);
    const v = await c.mudar("ouro");
    expect(v.status).toBe(422);
    expect(v.body.errors).toEqual([{ campo: "plano", mensagem: "Escolha o plano basico ou premium." }]);
  });

  describe("cancelar e reativar", () => {
    it("ativa: cancelada até a véspera, descarta o downgrade; reativa com as mesmas datas; encerra no fim", async () => {
      const c = await entrar();
      await c.ir("2027-03-10T09:00:00");
      await assinar(c, "premium");
      expect((await c.mudar("basico")).status).toBe(200);
      await c.ir("2027-03-20T09:00:00");

      const r = await c.cancelar();
      expect(r.status, r.text).toBe(200);
      expect(r.body).toMatchObject({
        status: "cancelada",
        plano: "premium",
        acesso_ate: "2027-04-09",
        proxima_cobranca: null,
        downgrade_para: null,
        hoje: "2027-03-20",
      });
      const de_novo = await c.cancelar();
      expect(de_novo.status).toBe(409);
      expect(de_novo.body.detail).toBe("Esta assinatura já foi cancelada.");

      const re = await c.reativar();
      expect(re.status, re.text).toBe(200);
      expect(re.body).toMatchObject({
        status: "ativa",
        periodo_inicio: "2027-03-10",
        periodo_fim: "2027-04-09",
        proxima_cobranca: { data: "2027-04-10", valor: 49.9, plano: "premium" },
        acesso_ate: null,
        downgrade_para: null,
      });
      const re2 = await c.reativar();
      expect(re2.status).toBe(409);
      expect(re2.body.detail).toBe("Só uma assinatura cancelada pode ser reativada.");

      expect((await c.cancelar()).status).toBe(200);
      await c.ir("2027-04-10T00:00:00");
      expect((await c.get()).body).toMatchObject({ status: "encerrada", encerrada_em: "2027-04-10" });
      expect(await cobrancas(c.sessionId)).toHaveLength(1);
      expect((await c.cancelar()).status).toBe(409);
      expect((await c.reativar()).status).toBe(409);
    });

    it("teste: acesso até o último dia do teste; reativar volta ao teste", async () => {
      const c = await entrar();
      await c.ir("2027-12-05T12:00:00");
      await assinar(c, "premium", CARTAO, true);
      const r = await c.cancelar();
      expect(r.body).toMatchObject({ status: "cancelada", acesso_ate: "2027-12-11" });
      const re = await c.reativar();
      expect(re.body).toMatchObject({ status: "teste", teste_ate: "2027-12-11" });
    });

    it("pendente: encerrada na hora", async () => {
      const c = await entrar();
      await pendente(c);
      await c.ir("2027-04-12T10:00:00");
      const r = await c.cancelar();
      expect(r.status, r.text).toBe(200);
      expect(r.body).toMatchObject({ status: "encerrada", encerrada_em: "2027-04-12", pendente_desde: null });
      expect(await cobrancas(c.sessionId)).toHaveLength(2);
      // A linha não guarda restos da pendência (a resposta já os esconde).
      const linha = await prisma.subscription.findFirstOrThrow({ where: { sessionId: c.sessionId } });
      expect(linha).toMatchObject({ pendenteDesde: null, motivoRecusa: null });
    });
  });

  describe("pagar agora e trocar o cartão", () => {
    it("retry com o …0341 salvo → 402 e mais uma cobrança pendencia recusada; em ativa → 409", async () => {
      const c = await entrar();
      await pendente(c);
      await c.ir("2027-04-11T10:00:00");
      const r = await c.pagar();
      expect(r.status).toBe(402);
      expect(r.body.detail).toBe("Pagamento recusado pelo emissor.");
      const todas = await cobrancas(c.sessionId);
      expect(todas).toHaveLength(3);
      expect(todas[2]).toMatchObject({
        numero: "AS-0003",
        tipo: "pendencia",
        status: "recusada",
        motivo: "Pagamento recusado pelo emissor.",
        plano: "premium",
        valorCentavos: 4990,
        cartaoFinal: "0341",
      });
      expect(todas[2]!.data.toISOString()).toBe(brt("2027-04-11T10:00:00").toISOString());
      expect((await c.get()).body).toMatchObject({ status: "pendente", pendente_desde: "2027-04-10" });

      expect((await c.cartao(CARTAO)).status).toBe(200);
      const a = await c.pagar();
      expect(a.status).toBe(409);
      expect(a.body.detail).toBe("Não há cobrança pendente.");
    });

    it("trocar para o …0002 em pendente → 402, cartão antigo mantido e nenhuma cobrança nova", async () => {
      const c = await entrar();
      await pendente(c);
      const r = await c.cartao(CARTAO_RECUSADO);
      expect(r.status).toBe(402);
      expect(r.body.detail).toBe("Pagamento recusado pelo emissor.");
      expect((await c.get()).body).toMatchObject({ status: "pendente", cartao: { final: "0341" } });
      expect(await cobrancas(c.sessionId)).toHaveLength(2);
    });

    it("em ativa: troca o cartão sem cobrar; vencido → 422; em encerrada → 409", async () => {
      const c = await entrar();
      await c.ir("2027-03-10T09:00:00");
      await assinar(c, "basico");
      const r = await c.cartao({ ...CARTAO_RECUSA_RENOVACAO, validade: "05/29" });
      expect(r.status, r.text).toBe(200);
      expect(r.body.cobranca).toBeNull();
      expect(r.body.assinatura).toMatchObject({
        status: "ativa",
        cartao: { final: "0341", validade: "05/29" },
      });

      const v = await c.cartao({ ...CARTAO, validade: "02/27" });
      expect(v.status).toBe(422);
      expect(v.body.errors).toEqual([{ campo: "cartao.validade", mensagem: "Cartão vencido." }]);

      // O …0341 salvo recusa a renovação de 10/04; 7 dias depois, encerrada.
      await c.ir("2027-04-17T00:00:00");
      expect((await c.get()).body.status).toBe("encerrada");
      const e = await c.cartao(CARTAO);
      expect(e.status).toBe(409);
      expect(e.body.detail).toBe("Esta assinatura terminou. Assine de novo.");
      const p = await c.pagar();
      expect(p.status).toBe(409);
      expect(p.body.detail).toBe("Não há cobrança pendente.");
      for (const plano of ["premium", "basico"]) {
        const m = await c.mudar(plano);
        expect(m.status).toBe(409);
        expect(m.body.detail).toBe("Esta assinatura terminou. Assine de novo.");
      }
      // O vencimento (422) vem antes do status.
      const v2 = await c.cartao({ ...CARTAO, validade: "02/27" });
      expect(v2.status).toBe(422);
      expect(v2.body.errors).toEqual([{ campo: "cartao.validade", mensagem: "Cartão vencido." }]);
    });
  });

  it("GET /charges: da mais nova para a mais antiga, valor em reais", async () => {
    const c = await entrar();
    await c.ir("2027-12-01T10:00:00");
    await assinar(c, "basico");
    await c.ir("2027-12-22T15:00:00");
    expect((await c.mudar("premium")).status).toBe(200);
    await c.ir("2028-01-01T09:00:00");
    const r = await c.cobrancas();
    expect(r.status, r.text).toBe(200);
    const lista = r.body as Charge[];
    expect(lista.map((x) => [x.numero, x.tipo, x.valor])).toEqual([
      ["AS-0003", "renovacao", 49.9],
      ["AS-0002", "upgrade", 6.45],
      ["AS-0001", "assinatura", 29.9],
    ]);
    expect(lista[0]).toMatchObject({
      data: "2028-01-01T03:00:00.000Z",
      plano: "premium",
      status: "aprovada",
      motivo: null,
      cartao_final: "1111",
    });
  });

  it("GET /charges: o número em ordem numérica (AS-100000, AS-10000, AS-9999)", async () => {
    const c = await entrar();
    await c.ir("2027-12-01T10:00:00");
    await assinar(c, "basico");
    const [primeira] = await cobrancas(c.sessionId);
    const { id: _id, ...resto } = primeira!;
    await prisma.subscriptionCharge.update({ where: { id: primeira!.id }, data: { numero: "AS-9999" } });
    await prisma.subscriptionCharge.createMany({
      data: ["AS-10000", "AS-100000"].map((numero) => ({ ...resto, numero })),
    });
    const r = await c.cobrancas();
    expect(r.status, r.text).toBe(200);
    expect((r.body as Charge[]).map((x) => x.numero)).toEqual(["AS-100000", "AS-10000", "AS-9999"]);
  });
});
