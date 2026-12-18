import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/create-test-app";

describe("cabeçalhos de segurança da API", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it("helmet ligado, mas sem HSTS: quem manda o HSTS é o Caddy, e nunca em localhost", async () => {
    const r = await request(app.getHttpServer()).get("/api/health");
    expect(r.headers["strict-transport-security"]).toBeUndefined();
    expect(r.headers).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "SAMEORIGIN",
      "cross-origin-opener-policy": "same-origin",
    });
    expect(r.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
});
