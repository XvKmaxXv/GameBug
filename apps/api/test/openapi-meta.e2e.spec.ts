import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPENAPI_TAGS } from "../src/configure-app";
import { createTestApp } from "./helpers/create-test-app";

interface Schema {
  info: { title: string; description: string };
  tags: { name: string; description: string }[];
  paths: Record<string, Record<string, { tags?: string[]; description?: string }>>;
  components?: { securitySchemes?: Record<string, unknown> };
}

describe("Swagger, ReDoc e OpenAPI", () => {
  let app: INestApplication;
  let schema: Schema;
  beforeAll(async () => {
    app = await createTestApp();
    schema = (await request(app.getHttpServer()).get("/api/openapi.json")).body as Schema;
  });
  afterAll(async () => app.close());

  it("swagger, redoc e openapi respondem", async () => {
    const server = app.getHttpServer();
    expect((await request(server).get("/api/docs")).status).toBe(200);
    const redoc = await request(server).get("/api/redoc");
    expect(redoc.status).toBe(200);
    expect(redoc.text.toLowerCase()).toContain("redoc");
    expect(schema.info.title).toBe("GameBug API");
    expect(schema.tags[0]?.name).toBe("Autenticação");
    expect(schema.tags.map((t) => t.name)).toContain("Ferramentas de teste");
  });

  it("o ReDoc aponta para o /api/openapi.json", async () => {
    const r = await request(app.getHttpServer()).get("/api/redoc");
    expect(r.headers["content-type"]).toMatch(/text\/html/);
    expect(r.text).toContain('spec-url="/api/openapi.json"');
  });

  it("tags na ordem definida, todas com descrição em pt-BR", () => {
    expect(schema.tags.map((t) => t.name)).toEqual(OPENAPI_TAGS.map((t) => t.name));
    expect(OPENAPI_TAGS.map((t) => t.name)).toEqual([
      "Autenticação",
      "Catálogo",
      "Carrinho e Checkout",
      "Aluguel",
      "Assinatura",
      "Biblioteca",
      "Perfil",
      "Lista de desejos",
      "Caixa de e-mail",
      "Notificações",
      "Ferramentas de teste",
      "Sistema",
    ]);
    for (const t of schema.tags) expect(t.description.length).toBeGreaterThan(0);
  });

  it("descrição diz que é um ambiente de treino de QA", () =>
    expect(schema.info.description).toMatch(/treino/i));

  it("Authorize com token Bearer", () => expect(schema.components?.securitySchemes).toHaveProperty("bearer"));

  it("/api/health documentado na tag Sistema", () => {
    const op = schema.paths["/api/health"]?.get;
    expect(op?.tags).toEqual(["Sistema"]);
    expect(op?.description).toBeTruthy();
  });

  it("toda rota tem tag e descrição", () => {
    for (const [path, ops] of Object.entries(schema.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        expect(op.tags?.length, `${method} ${path} sem tag`).toBeGreaterThan(0);
        expect(op.description, `${method} ${path} sem descrição`).toBeTruthy();
      }
    }
  });
});
