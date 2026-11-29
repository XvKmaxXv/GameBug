import type { INestApplication } from "@nestjs/common";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp, testEnv } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { type LoggedIn, login, refresh } from "../helpers/login";

const INVALIDA = "Sessão expirada ou inválida.";

describe("guard da sessão", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;

  const me = (token: string) => request(server).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
  const avancar = (token: string, body: object) =>
    request(server).post("/api/test/clock/advance").set("Authorization", `Bearer ${token}`).send(body);
  const recusado = (r: request.Response) => {
    expect(r.status).toBe(401);
    expect(r.body.detail).toBe(INVALIDA);
  };
  const assinar = (sid: string) =>
    new SignJWT({ sid })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("qa_user")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(testEnv().SECRET_KEY));

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("Bearer de sessão revogada + cookie válido → 401 (o Bearer vence)", async () => {
    const velha = await login(server, "qa_user");
    const nova = await login(server, "qa_user");
    await request(server).post("/api/auth/logout").set("Authorization", `Bearer ${velha.accessToken}`);
    const r = await request(server)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${velha.accessToken}`)
      .set("Cookie", nova.cookies);
    recusado(r);
  });

  it.each(["Basic x", "Bearer", "Token abc"])(
    "Authorization malformado (%s) cai para o cookie",
    async (h) => {
      const l = await login(server, "qa_user");
      const r = await request(server).get("/api/auth/me").set("Authorization", h).set("Cookie", l.cookies);
      expect(r.status).toBe(200);
    },
  );

  it("token expirado pelo relógio do login não revoga a sessão", async () => {
    const l = await login(server, "qa_user");
    expect((await avancar(l.accessToken, { minutos: 16, afeta_login: true })).status).toBe(200);
    recusado(await me(l.accessToken));
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.revokedAt).toBeNull();
    const { next } = await refresh(server, l);
    expect((await me(next!.accessToken)).status).toBe(200);
  });

  it("inatividade derruba", async () => {
    const l = await login(server, "qa_user");
    await avancar(l.accessToken, { minutos: 31, afeta_login: true });
    recusado(await me(l.accessToken));
    expect((await refresh(server, l)).r.status).toBe(401);
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
    expect(s.revokeReason).toBe("inatividade");
  });

  it("14 minutos sem uso ainda passa", async () => {
    const l = await login(server, "qa_user");
    await avancar(l.accessToken, { minutos: 14, afeta_login: true });
    expect((await me(l.accessToken)).status).toBe(200);
  });

  it("duração máxima derruba, mesmo com uso contínuo", async () => {
    let atual: LoggedIn = await login(server, "qa_user");
    for (let i = 0; i < 9; i++) {
      expect((await avancar(atual.accessToken, { minutos: 14, afeta_login: true })).status).toBe(200);
      const { next } = await refresh(server, atual);
      if (!next) break;
      atual = next;
    }
    recusado(await me(atual.accessToken));
    const s = await prisma.testSession.findUniqueOrThrow({ where: { id: atual.sessionId } });
    expect(s.revokeReason).toBe("duracao_maxima");
  });

  it("avançar 8 dias sem afeta_login mantém logado", async () => {
    const l = await login(server, "qa_user");
    expect((await avancar(l.accessToken, { dias: 8 })).status).toBe(200);
    expect((await me(l.accessToken)).status).toBe(200);
  });

  it("sid inexistente → 401", async () =>
    recusado(await me(await assinar("6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b"))));

  it("sid que não é UUID → 401, não 500", async () => recusado(await me(await assinar("nao-e-uuid"))));

  it("token adulterado ou lixo → 401", async () => {
    const l = await login(server, "qa_user");
    const [h, p, s] = l.accessToken.split(".");
    recusado(await me(`${h}.${p}x.${s}`));
    recusado(await me("lixo"));
  });
});
