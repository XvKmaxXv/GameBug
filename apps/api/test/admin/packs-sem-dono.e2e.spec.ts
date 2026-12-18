import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PACKS } from "../../src/bugs/packs";
import { BUG_PACKS } from "../../src/bugs/tokens";
import { createTestApp } from "../helpers/create-test-app";

describe("GET /api/admin/packs com um pacote fixo sem usuário de teste dono", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideProvider(BUG_PACKS).useValue({ ...PACKS, sem_dono: ["CAT_BUSCA_LENTA"] }),
    });
  });
  afterAll(async () => app.close());

  it("responde 500 em Problem Details, sem expor o erro de configuração", async () => {
    const server = app.getHttpServer();
    const login = await request(server)
      .post("/api/admin/login")
      .send({ usuario: "admin", senha: "admin-teste" });
    expect(login.status, login.text).toBe(200);
    const cookie = ((login.headers["set-cookie"] as unknown as string[]) ?? [])
      .find((c) => c.startsWith("gb_admin="))!
      .split(";")[0]!;
    const r = await request(server).get("/api/admin/packs").set("Cookie", cookie);
    expect(r.status).toBe(500);
    expect(r.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(r.body).toEqual({
      type: "about:blank",
      title: "Erro interno",
      status: 500,
      detail: "Ocorreu um erro inesperado. Tente novamente mais tarde.",
    });
    expect(r.text).not.toContain("sem_dono");
  });
});
