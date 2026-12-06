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

    it(`SUB_UPGRADE_SEM_PROPORCIONAL ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, cheio] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-12-01T10:00:00");
        expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
        await c.ir("2027-12-22T15:00:00");
        const r = await c.mudar("premium");
        expect(r.status, r.text).toBe(200);
        expect(r.body.cobranca).toMatchObject({ tipo: "upgrade", valor: cheio ? 20 : 6.45 });
        expect(r.body.assinatura.plano).toBe("premium");
      }
    });

    it(`SUB_DOWNGRADE_IMEDIATO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const [c, imediato] of [
        [bug, ligado],
        [qa, false],
      ] as const) {
        await c.ir("2027-03-10T09:00:00");
        expect((await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
        const r = await c.mudar("basico");
        expect(r.status, r.text).toBe(200);
        expect(r.body.cobranca).toBeNull();
        expect(r.body.assinatura).toMatchObject(
          imediato
            ? { plano: "basico", downgrade_para: null }
            : { plano: "premium", downgrade_para: "basico" },
        );
        expect(r.body.assinatura.proxima_cobranca).toMatchObject({ valor: 29.9, plano: "basico" });
      }
    });
  });
}

suite("bugs da assinatura ligados (subscription_bug_user)", {}, true);
suite("bugs da assinatura com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
