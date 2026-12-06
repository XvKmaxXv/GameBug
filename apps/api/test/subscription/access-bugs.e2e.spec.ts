import type { INestApplication } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, CARTAO_RECUSA_RENOVACAO, acesso, brt, cliente, relogio } from "./helpers";

const idDe = (slug: string) => GAMES.find((g) => g.slug === slug)!.id;
const RALLY = idDe("rally-das-dunas"); // Básico e Premium, nunca alugado
const REINO = idDe("reino-de-quartzo"); // aluguel inicial expirado, nenhum plano

const ASSINE_BASICO = "Assine o plano Básico para jogar.";
const PENDENTE = "Sua assinatura está com pagamento pendente.";
const INCLUSO = "Este jogo está incluso na sua assinatura.";

/** `subscription_bug_user` com os bugs (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;
    let em: ReturnType<typeof relogio>;

    const entrar = async (usuario: string) => {
      const l = await login(server, usuario);
      return {
        ...cliente(server, l.accessToken),
        ...acesso(server, l.accessToken),
        ir: (local: string) => em(l.sessionId, brt(local)),
      };
    };
    const usuarios = async () => ({
      bug: await entrar("subscription_bug_user"),
      qa: await entrar("qa_user"),
    });

    beforeAll(async () => {
      // O SUB_ASSINAR_LENTO (também no pacote) atrasaria cada assinatura em 6 s.
      const sleep = () => Promise.resolve();
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => app.close());
    afterEach(() => vi.useRealTimers());
    beforeEach(async () => {
      await truncateAll(prisma);
      em = relogio(prisma);
    });

    it(`SUB_RECUSA_MANTEM_ACESSO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, abre] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-12-05T12:00:00");
        const r = await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO_RECUSA_RENOVACAO });
        expect(r.status, r.text).toBe(201);
        await c.ir("2028-01-05T10:00:00");
        expect((await c.get()).body.status).toBe("pendente");
        const jogo = await c.jogar(RALLY);
        if (abre) expect(jogo.status, jogo.text).toBe(200);
        else expect([jogo.status, jogo.body.detail]).toEqual([403, PENDENTE]);
      }
    });

    it(`SUB_ALUGA_JOGO_DO_PLANO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, aluga] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-12-05T12:00:00");
        expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
        const r = await c.alugar(RALLY);
        if (!aluga) {
          expect([r.status, r.body.detail]).toEqual([409, INCLUSO]);
          continue;
        }
        expect(r.status, r.text).toBe(201);
        const pago = await c.pagar();
        expect(pago.status, pago.text).toBe(201);
        expect(pago.body.status).toBe("pago");
        expect(pago.body.itens).toMatchObject([{ jogo_id: RALLY, tipo: "aluguel" }]);
      }
    });

    it(`SUB_CANCELA_CORTA_ACESSO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, corta] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-12-05T12:00:00");
        expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
        expect((await c.cancelar()).status).toBe(200);
        const jogo = await c.jogar(RALLY);
        if (corta) expect([jogo.status, jogo.body.detail]).toEqual([403, ASSINE_BASICO]);
        else expect(jogo.status, jogo.text).toBe(200);
        expect((await c.get()).body).toMatchObject({ status: "cancelada", acesso_ate: "2028-01-04" });
      }
    });

    it(`RNT_EXPIRADO_JOGA ${ligado ? "ligado" : "desligado"} não abre jogos de plano sem assinatura`, async () => {
      const c = await entrar("rental_bug_user");
      await c.ir("2027-12-05T12:00:00");
      const reino = await c.jogar(REINO);
      expect(reino.status, reino.text).toBe(ligado ? 200 : 403);
      const rally = await c.jogar(RALLY);
      expect([rally.status, rally.body.detail]).toEqual([403, ASSINE_BASICO]);
    });
  });
}

suite("bugs do acesso pelo plano ligados (subscription_bug_user)", {}, true);
suite("bugs do acesso pelo plano com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
