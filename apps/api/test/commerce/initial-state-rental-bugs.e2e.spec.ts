import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { addDays, brasiliaDay, brasiliaMidnight } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { fixarMeioDia } from "../helpers/meio-dia";

const HORA = 3_600_000;

/**
 * Os bugs de vencimento valem também para os aluguéis iniciais (o seed existe para eles aparecerem sem
 * preparar nada). Cada um é isolado trocando `activeBugs` da sessão antes da 1ª leitura da compra.
 */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;

    /** `vence_em` (ms) e `inicio` dos aluguéis iniciais, com `codigos` ligados (ou o pacote inteiro). */
    const iniciais = async (usuario: string, codigos?: string[]) => {
      const l = await login(server, usuario);
      if (codigos) {
        await prisma.testSession.update({ where: { id: l.sessionId }, data: { activeBugs: codigos } });
      }
      const r = await request(server).get("/api/library").set("Authorization", `Bearer ${l.accessToken}`);
      expect(r.status).toBe(200);
      const alug = r.body.alugados as { slug: string; vence_em: string; inicio: string }[];
      const noite = alug.find((a) => a.slug === "noite-sem-lua")!;
      const reino = alug.find((a) => a.slug === "reino-de-quartzo")!;
      return { noite: Date.parse(noite.vence_em), reino: Date.parse(reino.vence_em), inicio: noite.inicio };
    };
    const certo = (inicio: string, dias: number) => brasiliaMidnight(addDays(inicio, dias)).getTime();

    beforeAll(async () => {
      fixarMeioDia();
      app = await createTestApp({
        env,
        configure: (b) => b.overrideProvider(SLEEP).useValue(vi.fn(() => Promise.resolve())),
      });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => {
      vi.useRealTimers();
      await app.close();
    });
    beforeEach(async () => truncateAll(prisma));

    it("qa_user: vencimentos iniciais certos (00:00 de Brasília de início + N)", async () => {
      const r = await iniciais("qa_user");
      expect(r.noite).toBe(certo(r.inicio, 7));
      expect(r.reino).toBe(certo(r.inicio, 3));
    });

    it(`RNT_VENCE_DIA_ANTES ${ligado ? "ligado" : "desligado"}: aluguéis iniciais vencem um dia antes`, async () => {
      const r = await iniciais("rental_bug_user", ["RNT_VENCE_DIA_ANTES"]);
      expect(r.noite).toBe(certo(r.inicio, ligado ? 6 : 7));
      expect(r.reino).toBe(certo(r.inicio, ligado ? 2 : 3));
    });

    it(`RNT_VIRADA_UTC ${ligado ? "ligado" : "desligado"}: aluguéis iniciais vencem 3 h antes`, async () => {
      const r = await iniciais("rental_bug_user", ["RNT_VIRADA_UTC"]);
      expect(r.noite).toBe(certo(r.inicio, 7) - (ligado ? 3 * HORA : 0));
      expect(r.reino).toBe(certo(r.inicio, 3) - (ligado ? 3 * HORA : 0));
    });

    it(`pacote inteiro ${ligado ? "ligado" : "desligado"}: os dois efeitos se somam`, async () => {
      const r = await iniciais("rental_bug_user");
      // Com os dois: 00:00 UTC do dia início + N − 1 = 21:00 de Brasília do dia início + N − 2 (um dia antes do último dia coberto).
      expect(r.noite).toBe(certo(r.inicio, ligado ? 6 : 7) - (ligado ? 3 * HORA : 0));
      if (ligado) expect(brasiliaDay(new Date(r.noite))).toBe(addDays(r.inicio, 5));
    });

    it(`reset do rental_bug_user ${ligado ? "ligado" : "desligado"}: as datas iniciais do pacote voltam`, async () => {
      const l = await login(server, "rental_bug_user");
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${l.accessToken}`);
      const lerAlugados = async () => {
        const r = await auth(request(server).get("/api/library"));
        return r.body.alugados as { slug: string; vence_em: string; inicio: string }[];
      };
      const lerNoite = async () => {
        const n = (await lerAlugados()).find((x) => x.slug === "noite-sem-lua")!;
        return { vence: Date.parse(n.vence_em), inicio: n.inicio };
      };
      const antes = await lerNoite();
      expect(antes.vence).toBe(certo(antes.inicio, ligado ? 6 : 7) - (ligado ? 3 * HORA : 0));
      expect(await lerAlugados()).toHaveLength(2);

      // Muda o estado: renova noite-sem-lua (carrinho + checkout) e aluga outro jogo.
      const idDe = async (slug: string) => (await prisma.game.findUniqueOrThrow({ where: { slug } })).id;
      const lib = await auth(request(server).get("/api/library"));
      const noiteId = (lib.body.alugados as { slug: string; id: string }[]).find(
        (x) => x.slug === "noite-sem-lua",
      )!.id;
      expect(
        (await auth(request(server).post(`/api/rentals/${noiteId}/renew`)).send({ dias: 7 })).status,
      ).toBe(201);
      expect(
        (
          await auth(request(server).post("/api/cart/items")).send({
            jogo_id: await idDe("pista-neon"),
            tipo: "aluguel",
            dias: 3,
            inicio: brasiliaDay(
              new Date((await auth(request(server).get("/api/cart"))).body.agora as string),
            ),
          })
        ).status,
      ).toBe(201);
      const carrinho = await auth(request(server).get("/api/cart"));
      const pago = await auth(request(server).post("/api/checkout"))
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
          total_esperado: carrinho.body.total as number,
        });
      expect(pago.status, pago.text).toBe(201);
      expect((await lerNoite()).vence).not.toBe(antes.vence);
      expect(await lerAlugados()).toHaveLength(3);

      expect((await auth(request(server).post("/api/test/reset"))).status).toBe(200);
      expect(await lerAlugados()).toHaveLength(2);
      expect(await lerNoite()).toEqual(antes);
    });
  });
}

suite("bugs de vencimento nos aluguéis iniciais (rental_bug_user)", {}, true);
suite("bugs de vencimento nos aluguéis iniciais com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
