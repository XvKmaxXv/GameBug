import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./helpers/create-test-app";

describe("GET /api/health", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => app.close());

  it("health ok", async () => {
    const r = await request(app.getHttpServer()).get("/api/health");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: "ok", database: "ok" });
  });

  it("cabeçalhos de segurança presentes", async () => {
    const r = await request(app.getHttpServer()).get("/api/health");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("GET /api/health com o banco fora do ar", () => {
  let app: INestApplication;
  beforeAll(async () => {
    const prismaFora = {
      $queryRaw: () => Promise.reject(new Error("conexão recusada")),
      $connect: () => Promise.resolve(),
      $disconnect: () => Promise.resolve(),
      onModuleInit: () => Promise.resolve(),
      onModuleDestroy: () => Promise.resolve(),
    };
    app = await createTestApp({ prisma: prismaFora });
  });
  afterAll(async () => app.close());

  it("health com banco fora responde 503", async () => {
    const r = await request(app.getHttpServer()).get("/api/health");
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ status: "degraded", database: "error" });
  });
});
