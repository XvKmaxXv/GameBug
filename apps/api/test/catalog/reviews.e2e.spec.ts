import type { INestApplication } from "@nestjs/common";
import { reviewSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { type LoggedIn, login } from "../helpers/login";

type Review = { autor: string; nota: number; comentario: string; da_sessao: boolean };

function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const sleep = vi.fn(() => Promise.resolve());

    const listar = (jogo: string, token?: string, query: Record<string, unknown> = {}) => {
      const r = request(server).get(`/api/games/${jogo}/reviews`).query(query);
      return token ? r.set("Authorization", `Bearer ${token}`) : r;
    };
    const avaliar = (jogo: string, token: string | null, body: unknown) => {
      const r = request(server)
        .post(`/api/games/${jogo}/reviews`)
        .send(body as object);
      return token ? r.set("Authorization", `Bearer ${token}`) : r;
    };
    const nota = async (jogo: string, token?: string) => {
      const r = request(server).get(`/api/games/${jogo}`);
      return (token ? await r.set("Authorization", `Bearer ${token}`) : await r).body as {
        nota: number;
        total_avaliacoes: number;
      };
    };

    beforeAll(async () => {
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => {
      await truncateAll(app.get(PrismaService));
      sleep.mockClear();
    });

    it("lista fixas da mais recente, 5 por página", async () => {
      const r = await listar("estrela-de-ferro");
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ pagina: 1, tamanho: 5, total: 6, total_paginas: 2 });
      expect(r.body.itens).toHaveLength(5);
      for (const i of r.body.itens) expect(reviewSchema.safeParse(i).success).toBe(true);
      const datas = (r.body.itens as { data: string }[]).map((i) => Date.parse(i.data));
      expect([...datas].sort((a, b) => b - a)).toEqual(datas);
      expect((await listar("estrela-de-ferro", undefined, { pagina: 2 })).body.itens).toHaveLength(1);
    });

    it("fixas com a mesma data: desempate numérico pelo id (fixa-9 antes de fixa-10)", async () => {
      const prisma = app.get(PrismaService);
      const [nove, dez] = await prisma.fixedReview.findMany({
        where: { id: { in: [9, 10] } },
        orderBy: { id: "asc" },
      });
      await prisma.fixedReview.update({ where: { id: 10 }, data: { data: nove!.data } });
      try {
        const r = await listar("estrela-de-ferro", undefined, { tamanho: 10 });
        const ids = (r.body.itens as { id: string }[]).map((i) => i.id);
        expect(ids.filter((id) => id === "fixa-9" || id === "fixa-10")).toEqual(["fixa-9", "fixa-10"]);
      } finally {
        await prisma.fixedReview.update({ where: { id: 10 }, data: { data: dez!.data } });
      }
    });

    it.each(["pagina", "tamanho"])("%s não numérico → 422 com mensagem em pt-BR", async (campo) => {
      const r = await listar("estrela-de-ferro", undefined, { [campo]: "abc" });
      expect(r.status).toBe(422);
      expect(r.body.errors).toEqual([{ campo, mensagem: `${campo} precisa ser um número inteiro` }]);
    });

    it("criar: 201, aparece só para esta sessão, no topo, e muda a nota dela", async () => {
      const qa = await login(server, "qa_user");
      const outra = await login(server, "qa_user");
      const antes = await nota("estrela-de-ferro", qa.accessToken);
      const r = await avaliar("estrela-de-ferro", qa.accessToken, { nota: 1, comentario: "  Não gostei.  " });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ autor: "qa_user", nota: 1, comentario: "Não gostei.", da_sessao: true });
      const minha = (await listar("estrela-de-ferro", qa.accessToken)).body.itens as Review[];
      expect(minha[0]).toMatchObject({ comentario: "Não gostei.", da_sessao: true });
      const dela = (await listar("estrela-de-ferro", outra.accessToken)).body.itens as Review[];
      expect(dela.some((i) => i.da_sessao)).toBe(false);
      const depois = await nota("estrela-de-ferro", qa.accessToken);
      expect(depois.total_avaliacoes).toBe(antes.total_avaliacoes + 1);
      expect(depois.nota).toBeLessThan(antes.nota);
      expect((await nota("estrela-de-ferro", outra.accessToken)).nota).toBe(antes.nota);
    });

    it("segunda avaliação no mesmo jogo → 409", async () => {
      const qa = await login(server, "qa_user");
      await avaliar("vale-dos-ecos", qa.accessToken, { nota: 5, comentario: "Lindo." });
      const r = await avaliar("vale-dos-ecos", qa.accessToken, { nota: 4, comentario: "De novo." });
      expect(r.status).toBe(409);
      expect(r.body.detail).toBe("Você já avaliou este jogo.");
    });

    it("12 avaliações ao mesmo tempo no mesmo jogo: uma 201 e as outras 409", async () => {
      const qa = await login(server, "qa_user");
      const http = app.getHttpServer() as import("node:http").Server;
      if (!http.listening) await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
      const { port } = http.address() as import("node:net").AddressInfo;
      const respostas = await Promise.all(
        Array.from({ length: 12 }, (_, n) =>
          fetch(`http://127.0.0.1:${port}/api/games/vale-dos-ecos/reviews`, {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${qa.accessToken}` },
            body: JSON.stringify({ nota: 5, comentario: `Ao mesmo tempo ${n}.` }),
          }),
        ),
      );
      expect(respostas.filter((r) => r.status === 201)).toHaveLength(1);
      expect(respostas.filter((r) => r.status === 409)).toHaveLength(11);
    });

    it.each([
      [{ nota: 0, comentario: "x" }],
      [{ nota: 6, comentario: "x" }],
      [{ nota: 4.5, comentario: "x" }],
      [{ nota: "5", comentario: "x" }],
      [{ nota: 5, comentario: "" }],
      [{ nota: 5, comentario: "   " }],
      [{ nota: 5, comentario: "x".repeat(501) }],
      [{ nota: 5 }],
    ])("corpo inválido %o → 422", async (body) => {
      const qa = await login(server, "qa_user");
      expect((await avaliar("vale-dos-ecos", qa.accessToken, body)).status).toBe(422);
    });

    it("500 caracteres é aceito", async () => {
      const qa = await login(server, "qa_user");
      expect(
        (await avaliar("vale-dos-ecos", qa.accessToken, { nota: 3, comentario: "x".repeat(500) })).status,
      ).toBe(201);
    });

    it("sem login → 401; token vencido → 401; jogo inexistente → 404", async () => {
      expect((await avaliar("vale-dos-ecos", null, { nota: 5, comentario: "x" })).status).toBe(401);
      const qa = await login(server, "qa_user");
      expect((await avaliar("nao-existe", qa.accessToken, { nota: 5, comentario: "x" })).status).toBe(404);
      expect((await listar("nao-existe")).status).toBe(404);
      await request(server)
        .post("/api/test/clock/advance")
        .set("Authorization", `Bearer ${qa.accessToken}`)
        .send({ minutos: 16, afeta_login: true });
      expect((await avaliar("vale-dos-ecos", qa.accessToken, { nota: 5, comentario: "x" })).status).toBe(401);
    });

    it("autor de conta do cadastro é o nome da conta", async () => {
      const prisma = app.get(PrismaService);
      await prisma.account.create({
        data: {
          email: "ana@exemplo.test",
          name: "Ana Teste",
          passwordHash: await hashPassword("segredo123"),
          status: "ativa",
          activeBugs: [],
        },
      });
      const ana = await login(server, "ana@exemplo.test", { senha: "segredo123" });
      const r = await avaliar("vale-dos-ecos", ana.accessToken, { nota: 5, comentario: "Ótimo." });
      expect(r.body.autor).toBe("Ana Teste");
    });

    it("reset apaga as avaliações da sessão e zera os contadores", async () => {
      const qa = await login(server, "qa_user");
      await avaliar("vale-dos-ecos", qa.accessToken, { nota: 5, comentario: "Lindo." });
      await request(server).get("/api/games").set("Authorization", `Bearer ${qa.accessToken}`);
      const r = await request(server)
        .post("/api/test/reset")
        .set("Authorization", `Bearer ${qa.accessToken}`);
      expect(r.status).toBe(200);
      expect(
        ((await listar("vale-dos-ecos", qa.accessToken)).body.itens as Review[]).some((i) => i.da_sessao),
      ).toBe(false);
      const s = await app.get(PrismaService).testSession.findUniqueOrThrow({ where: { id: qa.sessionId } });
      expect(s).toMatchObject({ catalogListCalls: 0, reviewsCreated: 0 });
      expect(
        (await avaliar("vale-dos-ecos", qa.accessToken, { nota: 4, comentario: "De novo." })).status,
      ).toBe(201);
    });

    it(`CAT_AVALIACOES_LENTAS ${ligado ? "ligado" : "desligado"} (slow_user)`, async () => {
      const slow = await login(server, "slow_user");
      await listar("vale-dos-ecos", slow.accessToken);
      if (ligado) expect(sleep).toHaveBeenCalledWith(6000);
      else expect(sleep).not.toHaveBeenCalled();
      sleep.mockClear();
      const qa = await login(server, "qa_user");
      await listar("vale-dos-ecos", qa.accessToken);
      await listar("vale-dos-ecos");
      expect(sleep).not.toHaveBeenCalled();
    });

    it(`CAT_AVALIACAO_DUPLICADA ${ligado ? "ligado" : "desligado"} (flaky_user)`, async () => {
      const flaky: LoggedIn = await login(server, "flaky_user");
      const t = flaky.accessToken;
      await avaliar("vale-dos-ecos", t, { nota: 5, comentario: "Primeira." });
      const minhas = async (jogo: string) =>
        ((await listar(jogo, t, { tamanho: 20 })).body.itens as Review[]).filter((i) => i.da_sessao);
      expect(await minhas("vale-dos-ecos")).toHaveLength(1);
      const antes = await nota("labirinto-de-vidro", t);
      expect((await avaliar("labirinto-de-vidro", t, { nota: 1, comentario: "Segunda." })).status).toBe(201);
      expect(await minhas("labirinto-de-vidro")).toHaveLength(ligado ? 2 : 1);
      expect((await nota("labirinto-de-vidro", t)).total_avaliacoes).toBe(
        antes.total_avaliacoes + (ligado ? 2 : 1),
      );
    });
  });
}

suite("avaliações com bugs ligados", {}, true);
suite("avaliações com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
