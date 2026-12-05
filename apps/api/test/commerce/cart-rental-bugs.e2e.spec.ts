import type { INestApplication } from "@nestjs/common";
import { type Cart, addDays, brasiliaDay } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const VALE = GAMES.find((g) => g.slug === "vale-dos-ecos")!;
const PISTA = GAMES.find((g) => g.slug === "pista-neon")!;

/** `rental_bug_user` com o bug (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;

    const cliente = (token: string) => {
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
      return {
        alugar: (jogo_id: number, dias: number, inicio: string) =>
          auth(request(server).post("/api/cart/items")).send({ jogo_id, tipo: "aluguel", dias, inicio }),
        coupon: (codigo: string) => auth(request(server).post("/api/cart/coupon")).send({ codigo }),
        cart: () => auth(request(server).get("/api/cart")),
      };
    };
    const usuarios = async () => ({
      bug: cliente((await login(server, "rental_bug_user")).accessToken),
      qa: cliente((await login(server, "qa_user")).accessToken),
    });
    const hoje = async (c: ReturnType<typeof cliente>) =>
      brasiliaDay(new Date(((await c.cart()).body as Cart).agora));

    beforeAll(async () => {
      app = await createTestApp({ env });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => truncateAll(app.get(PrismaService)));

    it(`RNT_PRECO_PERIODO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const d = await hoje(qa);
      const q = await qa.alugar(PISTA.id, 14, d);
      expect(q.body.itens[0].preco_vigente).toBe(PISTA.aluguelCentavos.d14 / 100);
      const b = await bug.alugar(PISTA.id, 14, d);
      expect(b.status, b.text).toBe(201);
      expect(b.body.itens[0].preco_vigente).toBe(
        (ligado ? PISTA.aluguelCentavos.d7 : PISTA.aluguelCentavos.d14) / 100,
      );
      // só o de 14 dias é afetado
      const b7 = await bug.alugar(VALE.id, 7, d);
      expect((b7.body as Cart).itens.at(-1)?.preco_vigente).toBe(VALE.aluguelCentavos.d7 / 100);
    });

    it(`RNT_CUPOM_NO_ALUGUEL ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const d = await hoje(qa);
      for (const c of [bug, qa]) await c.alugar(VALE.id, 7, d);
      const q = await qa.coupon("BEMVINDO10");
      expect(q.status).toBe(422);
      expect(q.body.detail).toBe("Este cupom não vale para aluguéis.");
      const b = await bug.coupon("BEMVINDO10");
      if (ligado) {
        expect(b.status, b.text).toBe(200);
        const desconto = Math.round(VALE.aluguelCentavos.d7 / 10) / 100;
        expect(b.body).toMatchObject({ desconto_cupom: desconto, cupom: { codigo: "BEMVINDO10" } });
      } else {
        expect(b.status).toBe(422);
        expect(b.body.detail).toBe("Este cupom não vale para aluguéis.");
      }
    });

    it(`RNT_INICIO_PASSADO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const ontem = addDays(await hoje(qa), -1);
      const q = await qa.alugar(VALE.id, 3, ontem);
      expect(q.status).toBe(422);
      expect(q.body.errors).toEqual([
        { campo: "inicio", mensagem: "A data de início não pode ser no passado." },
      ]);
      const b = await bug.alugar(VALE.id, 3, ontem);
      if (ligado) {
        expect(b.status, b.text).toBe(201);
        expect(b.body.itens[0]).toMatchObject({ inicio: ontem, ultimo_dia: addDays(ontem, 2) });
        // o limite de 30 dias continua
        const longe = await bug.alugar(PISTA.id, 3, addDays(await hoje(bug), 31));
        expect(longe.status).toBe(422);
        expect(longe.body.errors[0].mensagem).toBe("Escolha um início em até 30 dias.");
      } else {
        expect(b.status).toBe(422);
      }
    });
  });
}

suite("bugs do aluguel no carrinho ligados (rental_bug_user)", {}, true);
suite("bugs do aluguel no carrinho com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
