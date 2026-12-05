import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { addDays, brasiliaDay, brasiliaMidnight } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REAL_NOW } from "../../src/common/real-now";
import { SLEEP } from "../../src/common/sleep";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const idDe = (slug: string) => GAMES.findIndex((g) => g.slug === slug) + 1;
const VALE = "vale-dos-ecos";
const PISTA = "pista-neon";
const NOITE = "noite-sem-lua"; // aluguel inicial ativo, vence em 2 dias
const ESTRELA = "estrela-de-ferro";

/**
 * Bugs de data do aluguel no checkout. O `rental_bug_user` tem os três ligados (compõem); para testar cada
 * um sozinho, a lista `activeBugs` da sessão é trocada por só o código. O `qa_user` é o controle.
 */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;
    const relogio = { t: Date.now() };

    const cliente = (token: string, sessionId: string) => {
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
      const c = {
        sessionId,
        cart: () => auth(request(server).get("/api/cart")),
        agora: async () => new Date((await c.cart()).body.agora as string),
        /** Avança o relógio da sessão até 1 min depois da próxima meia-noite de Brasília. */
        passarMeiaNoite: async () => {
          const d = brasiliaDay(await c.agora());
          const falta = brasiliaMidnight(addDays(d, 1)).getTime() - (await c.agora()).getTime();
          await auth(request(server).post("/api/test/clock/advance")).send({
            minutos: Math.ceil(falta / 60_000) + 1,
          });
        },
        hoje: async () => brasiliaDay(new Date((await c.cart()).body.agora as string)),
        alugar: (slug: string, dias: number, inicio: string) =>
          auth(request(server).post("/api/cart/items")).send({
            jogo_id: idDe(slug),
            tipo: "aluguel",
            dias,
            inicio,
          }),
        comprar: (slug: string) =>
          auth(request(server).post("/api/cart/items")).send({ jogo_id: idDe(slug) }),
        rental: async (slug: string) => {
          const lista = (await auth(request(server).get("/api/library"))).body.alugados as {
            id: string;
            slug: string;
            vence_em: string;
            comeca_em: string;
          }[];
          return lista.find((r) => r.slug === slug)!;
        },
        renovar: async (slug: string, dias: number) =>
          auth(request(server).post(`/api/rentals/${(await c.rental(slug)).id}/renew`)).send({ dias }),
        pagar: async (key: string = randomUUID()) =>
          auth(request(server).post("/api/checkout"))
            .set("Idempotency-Key", key)
            .send({
              comprador: {
                nome: "Ana Teste",
                cpf: "529.982.247-25",
                email: `qa+${randomUUID()}@exemplo.test`,
              },
              pagamento: {
                tipo: "cartao",
                numero: "4111 1111 1111 1111",
                nome: "ANA TESTE",
                validade: "12/30",
                cvv: "123",
                parcelas: 1,
              },
              total_esperado: (await c.cart()).body.total as number,
            }),
        /** Deixa só `codigos` ligados na sessão (isola um bug). */
        isolar: (codigos: string[]) =>
          prisma.testSession.update({ where: { id: sessionId }, data: { activeBugs: codigos } }),
      };
      return c;
    };
    const bug = async () => {
      const l = await login(server, "rental_bug_user");
      return cliente(l.accessToken, l.sessionId);
    };
    const rotulo = ligado ? "ligado" : "desligado";

    beforeAll(async () => {
      app = await createTestApp({
        env,
        configure: (b) =>
          b
            .overrideProvider(SLEEP)
            .useValue(vi.fn(() => Promise.resolve()))
            .overrideProvider(REAL_NOW)
            .useValue(() => new Date(relogio.t)),
      });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => app.close());
    beforeEach(async () => {
      await truncateAll(prisma);
      relogio.t = Date.now();
    });

    /** Aluguel novo de 3 dias com início em `inicio`; devolve o `vence_em`. */
    const novo = async (c: Awaited<ReturnType<typeof bug>>, inicio: string) => {
      expect((await c.alugar(PISTA, 3, inicio)).status).toBe(201);
      const r = await c.pagar();
      expect(r.status, r.text).toBe(201);
      return (await c.rental(PISTA)).vence_em;
    };

    it(`RNT_VENCE_DIA_ANTES ${rotulo}: vence um dia antes (sozinho)`, async () => {
      const c = await bug();
      await c.isolar(["RNT_VENCE_DIA_ANTES"]);
      const d = await c.hoje();
      const esperado = brasiliaMidnight(addDays(d, ligado ? 2 : 3)).toISOString();
      expect(await novo(c, d)).toBe(esperado);
    });

    it(`RNT_VIRADA_UTC ${rotulo}: vence à meia-noite UTC (sozinho)`, async () => {
      const c = await bug();
      await c.isolar(["RNT_VIRADA_UTC"]);
      const d = await c.hoje();
      const dia = addDays(d, 3);
      expect(await novo(c, d)).toBe(ligado ? `${dia}T00:00:00.000Z` : `${dia}T03:00:00.000Z`);
    });

    it("com os dois bugs de data do rental_bug_user (compõem)", async () => {
      if (!ligado) return;
      const c = await bug();
      const d = await c.hoje();
      expect(await novo(c, d)).toBe(`${addDays(d, 2)}T00:00:00.000Z`);
    });

    it(`RNT_VENCE_DIA_ANTES ${rotulo}: a renovação também usa dias − 1 (sozinho)`, async () => {
      const c = await bug();
      await c.isolar(["RNT_VENCE_DIA_ANTES"]);
      const d = await c.hoje();
      await c.renovar(NOITE, 7);
      expect((await c.pagar()).status).toBe(201);
      expect((await c.rental(NOITE)).vence_em).toBe(
        brasiliaMidnight(addDays(d, ligado ? 1 + 6 : 2 + 7)).toISOString(),
      );
    });

    it(`RNT_RENOVA_DE_HOJE ${rotulo}: renovar 7 dias o ativo inicial vence em hoje + ${ligado ? 7 : 9}`, async () => {
      const c = await bug();
      await c.isolar(["RNT_RENOVA_DE_HOJE"]);
      const d = await c.hoje();
      expect((await c.renovar(NOITE, 7)).status).toBe(201);
      expect((await c.pagar()).status).toBe(201);
      expect((await c.rental(NOITE)).vence_em).toBe(
        brasiliaMidnight(addDays(d, ligado ? 7 : 9)).toISOString(),
      );
    });

    it(`RNT_INICIO_PASSADO ${rotulo} no checkout: início que passou com o relógio`, async () => {
      // rental_bug_user nos dois conjuntos: com BUGS_ENABLED=false o env desliga os bugs dele.
      const c = await bug();
      await c.isolar(["RNT_INICIO_PASSADO"]);
      const d = await c.hoje();
      expect((await c.alugar(PISTA, 3, d)).status).toBe(201);
      await c.passarMeiaNoite();
      const r = await c.pagar();
      if (ligado) {
        expect(r.status, r.text).toBe(201);
        const a = await c.rental(PISTA);
        const agora = await c.agora();
        expect(Math.abs(Date.parse(a.comeca_em) - agora.getTime())).toBeLessThan(5000);
        expect(a.vence_em).toBe(brasiliaMidnight(addDays(d, 3)).toISOString());
      } else {
        expect(r.status, r.text).toBe(409);
        expect(r.body.detail).toBe("A data de início de um aluguel já passou. Escolha outra.");
        expect(r.body.carrinho.itens[0]).toMatchObject({ jogo_id: idDe(PISTA), inicio: d });
      }
    });

    it(`CHK_PAGAMENTO_DUPLICADO ${rotulo}: aluguel na 2ª compra → 2 pedidos, 1 aluguel`, async () => {
      const l = await login(server, ligado ? "checkout_bug_user" : "qa_user");
      const c = cliente(l.accessToken, l.sessionId);
      const d = await c.hoje();
      await c.comprar(ESTRELA);
      expect((await c.pagar()).status).toBe(ligado ? 200 : 201);
      expect((await c.alugar(VALE, 7, d)).status).toBe(201);
      const b1 = await c.pagar();
      expect(b1.status, b1.text).toBe(ligado ? 200 : 201);
      const b2 = await c.pagar();
      if (ligado) {
        expect(b2.status, b2.text).toBe(200);
        expect(b2.body.id).not.toBe(b1.body.id);
        expect(b2.body.itens).toEqual(b1.body.itens);
      } else {
        expect(b2.status).toBe(409);
      }
      const rentals = await prisma.rental.findMany({ where: { sessionId: l.sessionId, gameId: idDe(VALE) } });
      expect(rentals).toHaveLength(1);
      expect(rentals[0]!.venceEm.toISOString()).toBe(brasiliaMidnight(addDays(d, 7)).toISOString());
      const ros = await prisma.rentalOrder.findMany({ where: { rentalId: rentals[0]!.id } });
      expect(ros).toHaveLength(ligado ? 2 : 1);
      expect(ros.every((r) => r.tipo === "aluguel" && r.dias === 7)).toBe(true);
    });
  });
}

suite("bugs do aluguel no checkout ligados (rental_bug_user)", {}, true);
suite("bugs do aluguel no checkout com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
