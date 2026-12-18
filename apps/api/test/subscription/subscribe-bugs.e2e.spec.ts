import type { INestApplication } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, brt, cliente, relogio } from "./helpers";

/** `subscription_bug_user` com os bugs (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;
    let em: ReturnType<typeof relogio>;
    const sleep = vi.fn(() => Promise.resolve());

    const entrar = async (usuario: string) => {
      const l = await login(server, usuario);
      return {
        ...cliente(server, l.accessToken),
        sessionId: l.sessionId,
        ir: (local: string) => em(l.sessionId, brt(local)),
      };
    };
    const usuarios = async () => ({
      bug: await entrar("subscription_bug_user"),
      qa: await entrar("qa_user"),
    });

    beforeAll(async () => {
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => app.close());
    afterEach(() => vi.useRealTimers());
    beforeEach(async () => {
      await truncateAll(prisma);
      sleep.mockClear();
      em = relogio(prisma);
    });

    it(`SUB_TESTE_COBRA_CEDO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, cedo] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-12-05T12:00:00");
        const r = await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
        expect(r.status, r.text).toBe(201);
        const primeira = cedo ? "2027-12-11" : "2027-12-12";
        expect(r.body.assinatura.proxima_cobranca.data).toBe(primeira);
        expect(r.body.assinatura.teste_ate).toBe(cedo ? "2027-12-10" : "2027-12-11");

        await c.ir(`${primeira}T00:00:00`);
        expect((await c.get()).body.status).toBe("ativa");
        const cobranca = await prisma.subscriptionCharge.findFirstOrThrow({
          where: { sessionId: c.sessionId },
        });
        expect(cobranca.data.toISOString()).toBe(brt(`${primeira}T00:00:00`).toISOString());
      }
    });

    it(`SUB_ANCORA_DERIVA ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, deriva] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-01-31T10:00:00");
        expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
        await c.ir("2027-02-28T10:00:00");
        const r = await c.get();
        expect(r.body.proxima_cobranca.data).toBe(deriva ? "2027-03-28" : "2027-03-31");
        expect(r.body.dia_ancora).toBe(deriva ? 28 : 31);
      }
    });

    it(`SUB_TESTE_REPETIDO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, repete] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-03-01T10:00:00");
        expect((await c.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO })).status).toBe(201);
        // Cancelada no teste (o cancelamento pela rota vem depois): encerra no dia da 1ª cobrança.
        await prisma.subscription.updateMany({
          where: { sessionId: c.sessionId },
          data: { status: "cancelada", statusAntesCancelar: "teste" },
        });
        await c.ir("2027-03-08T00:00:00");
        // Com o SUB_TESTE_COBRA_CEDO também ligado, o teste do subscription_bug_user acaba um dia antes.
        const fim = repete ? "2027-03-07" : "2027-03-08";
        expect((await c.get()).body).toMatchObject({ status: "encerrada", encerrada_em: fim });

        const r = await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
        if (repete) {
          expect(r.status, r.text).toBe(201);
          expect(r.body.assinatura.status).toBe("teste");
        } else {
          expect(r.status).toBe(409);
          expect(r.body.detail).toBe("Você já usou o teste grátis.");
        }
      }
    });

    it(`SUB_ASSINAR_LENTO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      expect((await qa.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO })).status).toBe(201);
      expect(sleep).not.toHaveBeenCalled();
      if (!ligado) {
        expect((await bug.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO })).status).toBe(201);
        expect(sleep).not.toHaveBeenCalled();
        return;
      }
      // Segura o atraso: a assinatura já está gravada enquanto a resposta não chega.
      let soltar: () => void = () => undefined;
      sleep.mockImplementationOnce(() => new Promise<void>((r) => (soltar = r)));
      let respondeu = false;
      const post = bug.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO }).then((r) => {
        respondeu = true;
        return r;
      });
      try {
        await vi.waitFor(() => expect(sleep).toHaveBeenCalledWith(6000));
        const durante = await bug.get();
        expect(durante.body).toMatchObject({ plano: "basico", status: "teste" });
        expect(respondeu).toBe(false);
      } finally {
        soltar();
      }
      expect((await post).status).toBe(201);
    });

    it(`SUB_VALOR_EM_CENTAVOS ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, centavos] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        const r = await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO });
        expect(r.body.assinatura.proxima_cobranca.valor).toBe(49.9);
        expect(r.body.cobranca.valor).toBe(49.9);
        expect((await c.get()).body.proxima_cobranca.valor).toBe(centavos ? 4990 : 49.9);
      }
    });
  });
}

suite("bugs da assinatura ligados (subscription_bug_user)", {}, true);
suite("bugs da assinatura com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
