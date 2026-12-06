import type { INestApplication } from "@nestjs/common";
import type { WishlistItem } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const PISTA = 11; // pista-neon, R$ 59,90, promoção R$ 39,90
const A = 2;
const B = 3;
const C = 8;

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
      const ids = (r: request.Response) => (r.body as WishlistItem[]).map((i) => i.jogo_id);
      return {
        ids,
        get: () => auth(request(server).get("/api/wishlist")),
        add: (jogo_id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id }),
        reorder: (jogo_ids: number[]) => auth(request(server).put("/api/wishlist/order")).send({ jogo_ids }),
      };
    };
    const vale = (usuario: string) => ligado && usuario === "profile_bug_user";

    it(`PRF_ORDEM_NAO_SALVA ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const usuario of ["profile_bug_user", "qa_user"]) {
        const c = await entrar(usuario);
        for (const id of [A, B, C]) await c.add(id);
        const r1 = await c.reorder([C, A, B]);
        expect(r1.status).toBe(200);
        expect(c.ids(r1)).toEqual([C, A, B]);
        expect(c.ids(await c.get())).toEqual(vale(usuario) ? [A, B, C] : [C, A, B]);
        // Com o mesmo 1º jogo, grava.
        const atual = c.ids(await c.get());
        const r2 = await c.reorder([atual[0]!, atual[2]!, atual[1]!]);
        expect(r2.status).toBe(200);
        expect(c.ids(await c.get())).toEqual([atual[0], atual[2], atual[1]]);
      }
    });

    it(`PRF_DESEJO_DUPLICADO ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const usuario of ["profile_bug_user", "qa_user"]) {
        const c = await entrar(usuario);
        for (const id of [A, B, C]) await c.add(id);
        const r = await c.add(A);
        if (vale(usuario)) {
          expect(r.status).toBe(201);
          expect(r.body.posicao).toBe(4);
          expect(c.ids(await c.get())).toEqual([A, B, C, A]);
        } else {
          expect(r.status).toBe(409);
          expect(r.body.detail).toBe("Este jogo já está na sua lista de desejos.");
          expect(c.ids(await c.get())).toEqual([A, B, C]);
        }
      }
    });

    it(`PRF_PROMO_IGNORADA ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const usuario of ["profile_bug_user", "qa_user"]) {
        const c = await entrar(usuario);
        const r = await c.add(PISTA);
        const item = (await c.get()).body[0];
        const esperado = vale(usuario)
          ? { preco: 59.9, preco_original: null, em_promocao: false }
          : { preco: 39.9, preco_original: 59.9, em_promocao: true };
        expect(item).toMatchObject(esperado);
        expect(r.body).toMatchObject(esperado);
      }
    });
  });
}

suite("bugs da lista de desejos ligados", {}, true);
suite("bugs da lista de desejos com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
