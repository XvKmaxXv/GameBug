import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAOS_SEEDS } from "../../src/bugs/definitions/catalog";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

type Item = { slug: string; nome: string; nota: number | null };
const A_100 = ["copa-das-nuvens", "estrela-de-ferro", "rally-das-dunas", "senhores-do-vento"];

function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const sleep = vi.fn(() => Promise.resolve());

    const games = (token: string, query: Record<string, unknown> = {}) =>
      request(server).get("/api/games").query(query).set("Authorization", `Bearer ${token}`);

    beforeAll(async () => {
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => {
      await truncateAll(app.get(PrismaService));
      sleep.mockClear();
    });

    it(`CAT_BUSCA_LENTA ${ligado ? "ligado" : "desligado"} (slow_user)`, async () => {
      const slow = await login(server, "slow_user");
      await games(slow.accessToken);
      expect(sleep).not.toHaveBeenCalled();
      expect((await games(slow.accessToken, { busca: "farol" })).status).toBe(200);
      if (ligado) expect(sleep).toHaveBeenCalledWith(4000);
      else expect(sleep).not.toHaveBeenCalled();
    });

    it("busca lenta nunca para o qa_user nem para visitante", async () => {
      const qa = await login(server, "qa_user");
      await games(qa.accessToken, { busca: "farol" });
      await request(server).get("/api/games").query({ busca: "farol" });
      expect(sleep).not.toHaveBeenCalled();
    });

    it(`CAT_FILTRO_PRECO_EXCLUSIVO ${ligado ? "ligado" : "desligado"} (chaos ${CHAOS_SEEDS.CAT_FILTRO_PRECO_EXCLUSIVO})`, async () => {
      const chaos = await login(server, "chaos_user", { seed: CHAOS_SEEDS.CAT_FILTRO_PRECO_EXCLUSIVO });
      const slugs = (
        (await games(chaos.accessToken, { preco_max: 100, tamanho: 48 })).body.itens as Item[]
      ).map((i) => i.slug);
      for (const s of A_100) expect(slugs.includes(s), s).toBe(!ligado);
    });

    it(`CAT_ORDEM_NOTA_DESEMPATE ${ligado ? "ligado" : "desligado"} (chaos ${CHAOS_SEEDS.CAT_ORDEM_NOTA_DESEMPATE})`, async () => {
      const chaos = await login(server, "chaos_user", { seed: CHAOS_SEEDS.CAT_ORDEM_NOTA_DESEMPATE });
      const itens = (await games(chaos.accessToken, { ordem: "nota", tamanho: 48 })).body.itens as Item[];
      const empates = itens
        .slice(1)
        .map((b, k) => [itens[k]!, b] as const)
        .filter(([a, b]) => a.nota === b.nota);
      expect(empates.length).toBeGreaterThan(0);
      for (const [a, b] of empates) {
        const ordem = a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
        expect(ligado ? ordem > 0 : ordem < 0, `${a.nome} / ${b.nome}`).toBe(true);
      }
    });

    it(`CAT_TOTAL_ERRADO ${ligado ? "ligado" : "desligado"} (chaos ${CHAOS_SEEDS.CAT_TOTAL_ERRADO})`, async () => {
      const chaos = await login(server, "chaos_user", { seed: CHAOS_SEEDS.CAT_TOTAL_ERRADO });
      const r = await games(chaos.accessToken, { tamanho: 13 });
      expect(r.body).toMatchObject(
        ligado ? { total: 39, total_paginas: 3 } : { total: 40, total_paginas: 4 },
      );
      expect(r.body.itens).toHaveLength(13);
      const vazio = await games(chaos.accessToken, { busca: "nenhum-jogo-tem-isso" });
      expect(vazio.body.total).toBe(0);
    });

    it(`CAT_LISTA_FALHA_INTERMITENTE ${ligado ? "ligado" : "desligado"} (flaky_user)`, async () => {
      const flaky = await login(server, "flaky_user");
      const status: number[] = [];
      for (let i = 1; i <= 7; i++) {
        if (i === 3) expect((await games(flaky.accessToken, { tamanho: 0 })).status).toBe(422);
        status.push((await games(flaky.accessToken)).status);
      }
      expect(status).toEqual(
        ligado ? [200, 200, 503, 200, 200, 503, 200] : [200, 200, 200, 200, 200, 200, 200],
      );
      if (ligado) {
        const r = await games(flaky.accessToken);
        expect(r.status).toBe(200);
      }
    });

    it("503 tem Problem Details com a mensagem do catálogo", async () => {
      if (!ligado) return;
      const flaky = await login(server, "flaky_user");
      await games(flaky.accessToken);
      await games(flaky.accessToken);
      const r = await games(flaky.accessToken);
      expect(r.status).toBe(503);
      expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
      expect(r.body).toMatchObject({
        title: "Serviço indisponível",
        detail: "Não foi possível carregar os jogos agora. Tente novamente.",
      });
    });

    it("detalhe e home não contam para a listagem do flaky_user", async () => {
      const flaky = await login(server, "flaky_user");
      const t = flaky.accessToken;
      await request(server).get("/api/home").set("Authorization", `Bearer ${t}`);
      await request(server).get("/api/games/2").set("Authorization", `Bearer ${t}`);
      expect((await games(t)).status).toBe(200);
      expect((await games(t)).status).toBe(200);
    });
  });
}

suite("bugs do catálogo ligados", {}, true);
suite("bugs do catálogo com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
