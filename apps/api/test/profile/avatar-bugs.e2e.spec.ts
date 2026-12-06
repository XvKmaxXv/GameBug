import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const MB = 1_048_576;
const png = (tamanho: number) => {
  const b = Buffer.alloc(tamanho);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  return b;
};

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

    const envia = async (usuario: string, tamanho: number) => {
      const l = await login(server, usuario);
      return request(server)
        .post("/api/profile/avatar")
        .set("Authorization", `Bearer ${l.accessToken}`)
        .attach("arquivo", png(tamanho), { filename: "a.png", contentType: "image/png" });
    };

    it(`PRF_AVATAR_SEM_LIMITE ${ligado ? "ligado" : "desligado"}`, async () => {
      expect((await envia("profile_bug_user", 3 * MB)).status).toBe(ligado ? 200 : 422);
      expect((await envia("profile_bug_user", 5 * MB)).status).toBe(ligado ? 200 : 422);
      const r = await envia("profile_bug_user", 5 * MB + 1);
      expect(r.status).toBe(422);
      expect(r.body.errors[0].mensagem).toBe("A imagem deve ter no máximo 1 MB.");
      expect((await envia("qa_user", 3 * MB)).status).toBe(422);
    });
  });
}

suite("avatar com bugs ligados", {}, true);
suite("avatar com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
