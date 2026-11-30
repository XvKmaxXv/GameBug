import type { INestApplication } from "@nestjs/common";
import type { Cart } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const VALE = 3; // vale-dos-ecos, R$ 79,90, sem promoção
const NOITE = 20; // noite-sem-lua, R$ 79,90, sem promoção
const PISTA = 11; // pista-neon, promoção R$ 39,90
const TORRES = 23; // torres-de-cristal, biblioteca inicial

/**
 * `usuario` com o bug (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle.
 */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const sleep = vi.fn(() => Promise.resolve());

    const cliente = (token: string) => {
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
      return {
        add: (jogo_id: number) => auth(request(server).post("/api/cart/items")).send({ jogo_id }),
        coupon: (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo }),
        detail: (slug: string) => auth(request(server).get(`/api/games/${slug}`)),
      };
    };
    const usuarios = async () => ({
      bug: cliente((await login(server, "checkout_bug_user")).accessToken),
      qa: cliente((await login(server, "qa_user")).accessToken),
    });

    beforeAll(async () => {
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => {
      await truncateAll(app.get(PrismaService));
      sleep.mockClear();
    });

    it(`CHK_CUPOM_ACUMULA_PROMO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) await c.add(PISTA);

      const b = await bug.coupon("BEMVINDO10");
      const q = await qa.coupon("BEMVINDO10");
      expect(q.status).toBe(422);
      expect(q.body.detail).toBe("Este cupom não vale para jogos em promoção.");
      if (ligado) {
        expect(b.status).toBe(200);
        expect(b.body).toMatchObject({ cupom: { codigo: "BEMVINDO10", desconto: 3.99 }, total: 35.91 });
      } else {
        expect(b.status).toBe(422);
        expect(b.body.detail).toBe(q.body.detail);
      }

      // Com um item sem promoção: o certo desconta só dele.
      for (const c of [bug, qa]) await c.add(VALE);
      const b2 = await bug.coupon("BEMVINDO10");
      const q2 = await qa.coupon("BEMVINDO10");
      expect(q2.body).toMatchObject({ subtotal: 119.8, desconto_cupom: 7.99, total: 111.81 });
      expect(b2.body).toMatchObject(
        ligado
          ? { subtotal: 119.8, desconto_cupom: 11.98, total: 107.82 }
          : { subtotal: 119.8, desconto_cupom: 7.99, total: 111.81 },
      );
    });

    it(`CHK_TOTAL_CENTAVO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) {
        await c.add(VALE);
        await c.add(NOITE);
      }
      const q = await qa.coupon("UMAVEZ");
      const b = await bug.coupon("UMAVEZ");
      expect(q.body).toMatchObject({ subtotal: 159.8, desconto_cupom: 23.97, total: 135.83 });
      expect(b.body).toMatchObject(
        ligado
          ? { subtotal: 159.8, desconto_cupom: 23.96, total: 135.84 }
          : { subtotal: 159.8, desconto_cupom: 23.97, total: 135.83 },
      );
    });

    it(`CHK_ACEITA_JOGO_COMPRADO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      expect((await qa.detail("torres-de-cristal")).body.na_biblioteca).toBe(true);
      const q = await qa.add(TORRES);
      expect(q.status).toBe(409);
      expect(q.body.detail).toBe("Você já tem este jogo.");

      expect((await bug.detail("torres-de-cristal")).body.na_biblioteca).toBe(!ligado);
      const b = await bug.add(TORRES);
      if (ligado) {
        expect(b.status).toBe(201);
        expect((b.body as Cart).itens.map((i) => i.jogo_id)).toEqual([TORRES]);
      } else {
        expect(b.status).toBe(409);
        expect(b.body.detail).toBe("Você já tem este jogo.");
      }
    });

    it(`CHK_CUPOM_CAIXA_ESPACO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) await c.add(VALE);
      for (const codigo of [" bemvindo10 ", "bemvindo10", "BEMVINDO10 "]) {
        expect((await qa.coupon(codigo)).status, codigo).toBe(200);
        const b = await bug.coupon(codigo);
        if (ligado) {
          expect(b.status, codigo).toBe(422);
          expect(b.body.detail).toBe("Cupom inválido.");
        } else expect(b.status, codigo).toBe(200);
      }
      expect((await bug.coupon("BEMVINDO10")).status).toBe(200);
    });

    it(`CHK_CUPOM_LENTO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      for (const c of [bug, qa]) await c.add(VALE);
      expect((await qa.coupon("BEMVINDO10")).status).toBe(200);
      expect(sleep).not.toHaveBeenCalled();
      expect((await bug.coupon("BEMVINDO10")).status).toBe(200);
      if (ligado) expect(sleep).toHaveBeenCalledWith(8000);
      else expect(sleep).not.toHaveBeenCalled();
    });
  });
}

suite("bugs do carrinho ligados (checkout_bug_user)", {}, true);
suite("bugs do carrinho com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
