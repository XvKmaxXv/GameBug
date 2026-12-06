import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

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
        get: () => auth(request(server).get("/api/profile")),
        patch: (body: object) => auth(request(server).patch("/api/profile")).send(body),
      };
    };

    it(`PRF_NOME_UM_CARACTERE ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const [usuario, aceita] of [
        ["profile_bug_user", ligado],
        ["qa_user", false],
      ] as const) {
        const c = await entrar(usuario);
        const curto = await c.patch({ nome_exibicao: "A" });
        const gravouCurto = (await c.get()).body.nome_exibicao;
        const vazio = await c.patch({ nome_exibicao: "   " });
        const gravouVazio = (await c.get()).body.nome_exibicao;
        if (aceita) {
          expect(curto.status).toBe(200);
          expect(curto.body.nome_exibicao).toBe("A");
          expect(gravouCurto).toBe("A");
          expect(vazio.status).toBe(200);
          expect(vazio.body.nome_exibicao).toBe("");
          expect(gravouVazio).toBe("");
        } else {
          expect(curto.status).toBe(422);
          expect(vazio.status).toBe(422);
        }
      }
    });

    it(`PRF_PREFERENCIA_NAO_PERSISTE ${ligado ? "ligado" : "desligado"}`, async () => {
      for (const [usuario, perde] of [
        ["profile_bug_user", ligado],
        ["qa_user", false],
      ] as const) {
        const c = await entrar(usuario);
        const r = await c.patch({ preferencias: { ofertas_email: true, avisos: false } });
        expect(r.status).toBe(200);
        expect(r.body.preferencias).toMatchObject({ ofertas_email: true, avisos: false });
        const g = await c.get();
        expect(g.body.preferencias).toMatchObject({ ofertas_email: !perde, avisos: false });
      }
    });
  });
}

suite("bugs do perfil ligados", {}, true);
suite("bugs do perfil com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
