import { Controller, Get, Module, Req } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import type { Request } from "express";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/create-test-app";

/** Rota só de teste: devolve o que o Express calculou a partir dos cabeçalhos do proxy. */
@Controller("teste-proxy")
class ProxyController {
  @Get()
  info(@Req() req: Request) {
    return { ip: req.ip, secure: req.secure };
  }
}

@Module({ controllers: [ProxyController] })
class ProxyModule {}

const apps: INestApplication[] = [];
async function subir(hops: string): Promise<INestApplication> {
  const app = await createTestApp({ env: { TRUST_PROXY_HOPS: hops }, extraImports: [ProxyModule] });
  apps.push(app);
  return app;
}
afterAll(async () => {
  for (const a of apps) await a.close();
});

const cookieAdmin = (r: request.Response) =>
  ((r.headers["set-cookie"] as unknown as string[] | undefined) ?? []).find((c) => c.startsWith("gb_admin="));

describe("trust proxy", () => {
  it("1 salto: só o último X-Forwarded-For vale e X-Forwarded-Proto https vale", async () => {
    const app = await subir("1");
    const r = await request(app.getHttpServer())
      .get("/api/teste-proxy")
      .set("X-Forwarded-For", "1.2.3.4, 9.9.9.9")
      .set("X-Forwarded-Proto", "https");
    expect(r.body).toEqual({ ip: "9.9.9.9", secure: true });
  });

  it("1 salto com X-Forwarded-Proto em lista: o Express usa o primeiro valor (o nginx só repassa `https` exato)", async () => {
    // A API confia no salto da frente para o protocolo. Uma lista forjada pelo cliente ("https, http") não
    // chega até aqui no Docker: o nginx troca qualquer valor que não seja `https` exato pelo $scheme.
    const app = await subir("1");
    const r = await request(app.getHttpServer())
      .get("/api/teste-proxy")
      .set("X-Forwarded-For", "9.9.9.9")
      .set("X-Forwarded-Proto", "https, http");
    expect(r.body).toEqual({ ip: "9.9.9.9", secure: true });
    const http = await request(app.getHttpServer())
      .get("/api/teste-proxy")
      .set("X-Forwarded-For", "9.9.9.9")
      .set("X-Forwarded-Proto", "http, https");
    expect(http.body.secure).toBe(false);
  });

  it("0 saltos: cabeçalhos do cliente são ignorados", async () => {
    const app = await subir("0");
    const r = await request(app.getHttpServer())
      .get("/api/teste-proxy")
      .set("X-Forwarded-For", "1.2.3.4, 9.9.9.9")
      .set("X-Forwarded-Proto", "https");
    expect(r.body.ip).toMatch(/^(::ffff:)?127\.0\.0\.1$|^::1$/);
    expect(r.body.secure).toBe(false);
  });

  it("cookie do admin: sem Secure com 0 saltos, mesmo com X-Forwarded-Proto forjado", async () => {
    const app = await subir("0");
    const r = await request(app.getHttpServer())
      .post("/api/admin/login")
      .set("X-Forwarded-Proto", "https")
      .send({ usuario: "admin", senha: "admin-teste" });
    expect(r.status, r.text).toBe(200);
    expect(cookieAdmin(r)).not.toMatch(/;\s*Secure/i);
  });

  it("cookie do admin: com Secure quando o salto confiável diz https", async () => {
    const app = await subir("1");
    const r = await request(app.getHttpServer())
      .post("/api/admin/login")
      .set("X-Forwarded-Proto", "https")
      .send({ usuario: "admin", senha: "admin-teste" });
    expect(r.status, r.text).toBe(200);
    expect(cookieAdmin(r)).toMatch(/;\s*Secure/i);
  });
});
