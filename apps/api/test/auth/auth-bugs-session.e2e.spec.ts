import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, refresh } from "../helpers/login";

/**
 * Bugs de sessão do auth_bug_user, ligados e desligados.
 * Com BUGS_ENABLED=false, o auth_bug_user se comporta igual ao qa_user.
 */
function suite(nome: string, env: Record<string, string>, ligado: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;
    const me = (t: string) => request(server).get("/api/auth/me").set("Authorization", `Bearer ${t}`);

    beforeAll(async () => {
      app = await createTestApp({ env });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => truncateAll(app.get(PrismaService)));

    it(`AUTH_LOGOUT_NAO_REVOGA ${ligado ? "ligado" : "desligado"}`, async () => {
      const l = await login(server, "auth_bug_user");
      const out = await request(server).post("/api/auth/logout").set("Cookie", l.cookies);
      expect(out.status).toBe(204);
      expect((out.headers["set-cookie"] as unknown as string[]).join(";")).toMatch(/gb_access=;/);
      expect((await me(l.accessToken)).status).toBe(ligado ? 200 : 401);
      expect((await refresh(server, l)).r.status).toBe(ligado ? 200 : 401);
    });

    it(`AUTH_INATIVIDADE_IGNORADA ${ligado ? "ligado" : "desligado"}`, async () => {
      const l = await login(server, "auth_bug_user");
      await request(server)
        .post("/api/test/clock/advance")
        .set("Authorization", `Bearer ${l.accessToken}`)
        .send({ minutos: 31, afeta_login: true });
      // O token de acesso venceu (15 min) nos dois casos; o que muda é se a renovação ainda funciona.
      expect((await me(l.accessToken)).status).toBe(401);
      const { r, next } = await refresh(server, l);
      expect(r.status).toBe(ligado ? 200 : 401);
      if (ligado) expect((await me(next!.accessToken)).status).toBe(200);
    });

    it("a duração máxima vale mesmo com o bug de inatividade", async () => {
      const l = await login(server, "auth_bug_user");
      await request(server)
        .post("/api/test/clock/advance")
        .set("Authorization", `Bearer ${l.accessToken}`)
        .send({ horas: 2, minutos: 1, afeta_login: true });
      expect((await refresh(server, l)).r.status).toBe(401);
    });

    it("qa_user nunca tem os bugs", async () => {
      const l = await login(server, "qa_user");
      await request(server).post("/api/auth/logout").set("Cookie", l.cookies);
      expect((await me(l.accessToken)).status).toBe(401);
    });
  });
}

suite("bugs de sessão ligados", {}, true);
suite("bugs de sessão com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
