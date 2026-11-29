import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

const AVANCO_INVALIDO = "Avanço inválido: informe um valor positivo de até 3650 dias no total.";

describe("relógio da conta", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    const prisma = app.get(PrismaService);
    await truncateAll(prisma);
    await prisma.account.create({
      data: {
        email: "relogio@exemplo.test",
        name: "Rê",
        passwordHash: await hashPassword("segredo123"),
        status: "ativa",
        activeBugs: [],
      },
    });
  });

  it("consultar, avançar e reset", async () => {
    const g = await request(server).get("/api/test/account-clock").query({ email: "Relogio@Exemplo.test" });
    expect(g.status).toBe(200);
    expect(g.body).toMatchObject({ email: "relogio@exemplo.test", deslocamento_segundos: 0 });
    expect(Math.abs(Date.parse(g.body.agora) - Date.now())).toBeLessThan(5000);

    const a = await request(server)
      .post("/api/test/account-clock/advance")
      .send({ email: "relogio@exemplo.test", horas: 1, minutos: 30 });
    expect(a.status).toBe(200);
    expect(a.body.deslocamento_segundos).toBe(5400);
    const b = await request(server)
      .post("/api/test/account-clock/advance")
      .send({ email: "relogio@exemplo.test", dias: 1 });
    expect(b.body.deslocamento_segundos).toBe(5400 + 86400);

    const z = await request(server)
      .post("/api/test/account-clock/reset")
      .send({ email: "relogio@exemplo.test" });
    expect(z.status).toBe(200);
    expect(z.body.deslocamento_segundos).toBe(0);
  });

  it("e-mail sem conta → 404", async () => {
    const r = await request(server).get("/api/test/account-clock").query({ email: "nada@exemplo.test" });
    expect(r.status).toBe(404);
    expect(r.body.detail).toBe("Conta não encontrada.");
    const a = await request(server)
      .post("/api/test/account-clock/advance")
      .send({ email: "nada@exemplo.test", dias: 1 });
    expect(a.status).toBe(404);
  });

  it.each([
    [{ email: "relogio@exemplo.test", dias: -1 }],
    [{ email: "relogio@exemplo.test" }],
    [{ email: "relogio@exemplo.test", dias: 4000 }],
    [{ email: "relogio@exemplo.test", dias: "dez" }],
    [{ dias: 1 }],
  ])("avanço inválido %o → 422", async (body) => {
    const r = await request(server).post("/api/test/account-clock/advance").send(body);
    expect(r.status).toBe(422);
    expect(r.body.detail).toBe(AVANCO_INVALIDO);
  });

  it("e-mail ausente na consulta → 422", async () => {
    expect((await request(server).get("/api/test/account-clock")).status).toBe(422);
  });
});
