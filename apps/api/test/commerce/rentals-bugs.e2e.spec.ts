import type { INestApplication } from "@nestjs/common";
import type { Rental } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { fixarMeioDia } from "../helpers/meio-dia";

const REINO = GAMES.findIndex((g) => g.slug === "reino-de-quartzo") + 1;

/** `rental_bug_user` com o bug (ligado = espera o desvio) e o `qa_user` com o mesmo roteiro como controle. */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const sleep = vi.fn(() => Promise.resolve());

    const cliente = (token: string) => {
      const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
      return {
        rentals: () => auth(request(server).get("/api/rentals")),
        rental: (id: string) => auth(request(server).get(`/api/rentals/${id}`)),
        library: () => auth(request(server).get("/api/library")),
        play: (id: number) => auth(request(server).post(`/api/library/${id}/play`)),
      };
    };
    const usuarios = async () => ({
      bug: cliente((await login(server, "rental_bug_user")).accessToken),
      qa: cliente((await login(server, "qa_user")).accessToken),
    });

    beforeAll(async () => {
      fixarMeioDia();
      app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
      server = app.getHttpServer();
    });
    afterAll(async () => {
      vi.useRealTimers();
      await app.close();
    });
    beforeEach(async () => {
      await truncateAll(app.get(PrismaService));
      sleep.mockClear();
    });

    it(`RNT_EXPIRADO_JOGA ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const q = await qa.play(REINO);
      expect(q.status).toBe(403);
      expect(q.body.detail).toBe("Seu aluguel expirou.");
      const b = await bug.play(REINO);
      if (ligado) expect(b.status, b.text).toBe(200);
      else expect(b.status).toBe(403);
    });

    it(`RNT_DIAS_RESTANTES_NEGATIVO ${ligado ? "ligado" : "desligado"}`, async () => {
      const { bug, qa } = await usuarios();
      const expirado = async (c: ReturnType<typeof cliente>) =>
        ((await c.rentals()).body as Rental[]).find((r) => r.status === "expirado")!;
      expect((await expirado(qa)).dias_restantes).toBe(0);
      expect((await expirado(bug)).dias_restantes).toBe(ligado ? -4 : 0);
      // -4 e não -2 para o reino-de-quartzo: com o pacote inteiro, RNT_VENCE_DIA_ANTES e RNT_VIRADA_UTC
      // adiantam o vencimento inicial dele (21:00 do dia início + 1, e hoje é início + 5)
      // o desvio é só do GET /api/rentals: biblioteca e detalhe continuam em 0
      const daBiblioteca = ((await bug.library()).body.alugados as Rental[]).find(
        (r) => r.status === "expirado",
      )!;
      expect(daBiblioteca.dias_restantes).toBe(0);
      expect((await bug.rental(daBiblioteca.id)).body.dias_restantes).toBe(0);
    });

    it(`RNT_LISTA_LENTA ${ligado ? "ligado" : "desligado"}: só GET /api/rentals`, async () => {
      const { bug, qa } = await usuarios();
      await qa.rentals();
      expect(sleep).not.toHaveBeenCalled();
      await bug.library();
      expect(sleep).not.toHaveBeenCalled();
      await bug.rentals();
      if (ligado) expect(sleep).toHaveBeenCalledExactlyOnceWith(6000);
      else expect(sleep).not.toHaveBeenCalled();
    });
  });
}

suite("bugs de listagem do aluguel ligados (rental_bug_user)", {}, true);
suite("bugs de listagem do aluguel com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
