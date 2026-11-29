import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const cadastrar = (email: string) =>
      request(server).post("/api/auth/register").send({ nome: "Ana Teste", email, senha: "segredo123" });

    beforeAll(async () => {
      app = await createTestApp({ env });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => truncateAll(app.get(PrismaService)));

    it(`AUTH_EMAIL_DUPLICADO ${ligado ? "ligado" : "desligado"} numa conta @auth-bug.test`, async () => {
      expect((await cadastrar("Ana@auth-bug.test")).status).toBe(201);
      const segunda = await cadastrar("ana@auth-bug.test");
      expect(segunda.status).toBe(ligado ? 201 : 409);
      const caixa = await request(server).get("/api/inbox").query({ to: "ana@auth-bug.test" });
      expect(caixa.body).toHaveLength(ligado ? 2 : 1);
      if (ligado) {
        // Cada conta confirma e entra pelo e-mail exato.
        for (const [i, email] of ["ana@auth-bug.test", "Ana@auth-bug.test"].entries()) {
          const msg = (caixa.body as { para: string; codigo: string }[]).find((m) => m.para === email)!;
          const c = await request(server).post("/api/auth/confirm").send({ email, codigo: msg.codigo });
          expect(c.status, `confirmação ${i}`).toBe(200);
          await login(server, email, { senha: "segredo123" });
        }
      }
    });

    it("conta comum nunca duplica", async () => {
      expect((await cadastrar("Ana@exemplo.test")).status).toBe(201);
      expect((await cadastrar("ana@exemplo.test")).status).toBe(409);
    });
  });
}

suite("e-mail duplicado com bugs ligados", {}, true);
suite("e-mail duplicado com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
