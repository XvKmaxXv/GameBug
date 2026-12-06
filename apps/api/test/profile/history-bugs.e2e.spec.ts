import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { HistoryItem } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO } from "../subscription/helpers";

const LIVRES = Array.from({ length: 40 }, (_, i) => i + 1).filter((i) => i !== 23 && i !== 17);

/** `profile_bug_user` com os bugs (ligado = espera o desvio); o `qa_user` com o mesmo roteiro é o controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    let prisma: PrismaService;

    beforeAll(async () => {
      app = await createTestApp({ env });
      server = app.getHttpServer();
      prisma = app.get(PrismaService);
    });
    afterAll(async () => app.close());
    beforeEach(async () => truncateAll(prisma));

    const entrar = async (usuario: string) => {
      const l = await login(server, usuario);
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${l.accessToken}`);
      return {
        hist: (q = "") => auth(request(server).get(`/api/profile/history${q}`)),
        wish: (id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id: id }),
        comprar: async (id: number) => {
          await auth(request(server).post("/api/cart/items")).send({ jogo_id: id });
          const total = (await auth(request(server).get("/api/cart"))).body.total;
          return auth(request(server).post("/api/checkout"))
            .set("Idempotency-Key", randomUUID())
            .send({
              comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@example.com" },
              pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
              total_esperado: total,
            });
        },
      };
    };
    const nums = (r: request.Response) => (r.body.itens as HistoryItem[]).map((i) => i.numero);

    it(`PRF_HISTORICO_VALOR_TEXTO ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const [usuario, bug] of [
        ["profile_bug_user", ligado],
        ["qa_user", false],
      ] as const) {
        const c = await entrar(usuario);
        expect((await c.comprar(2)).status).toBe(201);
        const r = await c.hist("?ordem=valor&direcao=desc");
        expect(nums(r)).toEqual(
          bug ? ["GB-0001", "GB-0002", "GB-0003", "GB-0004"] : ["GB-0004", "GB-0001", "GB-0002", "GB-0003"],
        );
      }
    });

    it(`PRF_HISTORICO_PAGINA_REPETE ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const [usuario, bug] of [
        ["profile_bug_user", ligado],
        ["qa_user", false],
      ] as const) {
        const c = await entrar(usuario);
        for (const id of LIVRES.slice(0, 8)) expect((await c.wish(id)).status).toBe(201);
        const p1 = await c.hist();
        const p2 = await c.hist("?pagina=2");
        expect(nums(p1).slice(-2)).toEqual(["GB-0003", "GB-0002"]);
        expect(nums(p2)).toEqual(bug ? ["GB-0002"] : ["GB-0001"]);
        const todos = [...nums(p1), ...nums(p2)];
        expect(todos.includes("GB-0001")).toBe(!bug);
      }
    });
  });
}

suite("histórico (bugs ligados)", {}, true);
suite("histórico (BUGS_ENABLED=false)", { BUGS_ENABLED: "false" }, false);
