import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPENAPI_TAGS } from "../src/configure-app";
import { createTestApp } from "./helpers/create-test-app";

interface Schema {
  info: { title: string; description: string };
  tags: { name: string; description: string }[];
  paths: Record<
    string,
    Record<
      string,
      { tags?: string[]; description?: string; security?: unknown[]; responses?: Record<string, unknown> }
    >
  >;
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

  it("toda rota com security documenta o 401, e todo 401 vem com security (menos login e refresh)", () => {
    // Login e refresh respondem 401 por credencial ou cookie inválido, sem exigir o token de acesso.
    const semToken = new Set(["post /api/auth/login", "post /api/auth/refresh"]);
    const faltas: string[] = [];
    for (const [path, ops] of Object.entries(schema.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        const rota = `${method} ${path}`;
        const tem401 = "401" in (op.responses ?? {});
        if (op.security && !tem401) faltas.push(`${rota}: security sem 401`);
        if (tem401 && !op.security && !semToken.has(rota)) faltas.push(`${rota}: 401 sem security`);
      }
    }
    expect(faltas).toEqual([]);
  });

  it("toda resposta 2xx em JSON tem exemplo no próprio conteúdo da resposta", () => {
    type Conteudo = { example?: unknown; examples?: unknown; schema?: { example?: unknown } };
    const faltas: string[] = [];
    for (const [path, ops] of Object.entries(schema.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        for (const [st, r] of Object.entries(op.responses ?? {})) {
          const content = (r as { content?: Record<string, Conteudo> }).content;
          if (!st.startsWith("2") || !content) continue;
          for (const [tipo, c] of Object.entries(content)) {
            if (tipo.includes("json") && !c.example && !c.examples && !c.schema?.example)
              faltas.push(`${method} ${path} ${st}`);
          }
        }
      }
    }
    expect(faltas).toEqual([]);
  });

  it("rotas da Etapa 1 documentadas, com exemplos, e as protegidas com security", () => {
    const rotas: [string, string, boolean][] = [
      ["post", "/api/auth/login", false],
      ["post", "/api/auth/refresh", false],
      ["post", "/api/auth/logout", false],
      ["get", "/api/auth/me", true],
      ["post", "/api/auth/register", false],
      ["post", "/api/auth/confirm", false],
      ["post", "/api/auth/confirm/resend", false],
      ["post", "/api/auth/password/forgot", false],
      ["post", "/api/auth/password/reset", false],
      ["get", "/api/inbox", false],
      ["delete", "/api/inbox", false],
      ["get", "/api/inbox/{id}", false],
      ["post", "/api/inbox/{id}/read", false],
      ["get", "/api/test/account-clock", false],
      ["post", "/api/test/account-clock/advance", false],
      ["post", "/api/test/account-clock/reset", false],
      ["get", "/api/test/clock", true],
      ["post", "/api/test/clock/advance", true],
    ];
    for (const [metodo, rota, protegida] of rotas) {
      const op = schema.paths[rota]?.[metodo];
      expect(op, `${metodo.toUpperCase()} ${rota} ausente`).toBeDefined();
      expect(op!.description, `${metodo} ${rota} sem descrição`).toBeTruthy();
      expect(Object.keys(op!.responses ?? {}).length, `${metodo} ${rota} sem respostas`).toBeGreaterThan(0);
      if (protegida) expect(op!.security, `${metodo} ${rota} sem security`).toBeTruthy();
    }
  });

  it("rotas do catálogo (Etapa 2) documentadas na tag Catálogo, e a avaliação com security", () => {
    const rotas: [string, string, boolean][] = [
      ["get", "/api/games", false],
      ["get", "/api/games/{id}", false],
      ["get", "/api/genres", false],
      ["get", "/api/platforms", false],
      ["get", "/api/home", false],
      ["get", "/api/games/{id}/reviews", false],
      ["post", "/api/games/{id}/reviews", true],
    ];
    for (const [metodo, rota, protegida] of rotas) {
      const op = schema.paths[rota]?.[metodo];
      expect(op, `${metodo.toUpperCase()} ${rota} ausente`).toBeDefined();
      expect(op!.tags, `${metodo} ${rota} fora da tag Catálogo`).toEqual(["Catálogo"]);
      expect(op!.description, `${metodo} ${rota} sem descrição`).toBeTruthy();
      expect(Object.keys(op!.responses ?? {}).length, `${metodo} ${rota} sem respostas`).toBeGreaterThan(0);
      if (protegida) expect(op!.security, `${metodo} ${rota} sem security`).toBeTruthy();
      // Rotas abertas também: token presente mas inválido → 401.
      expect(op!.responses, `${metodo} ${rota} sem 401`).toHaveProperty("401");
    }
  });
  it("rotas da Etapa 3 (carrinho, checkout, pedidos, biblioteca) documentadas, com status, exemplos e security", () => {
    type Op = {
      tags?: string[];
      description?: string;
      security?: unknown[];
      responses?: Record<string, unknown>;
    };
    const rotas: [string, string, string, string[]][] = [
      ["get", "/api/cart", "Carrinho e Checkout", ["200", "401"]],
      ["post", "/api/cart/items", "Carrinho e Checkout", ["201", "401", "404", "409", "422"]],
      ["delete", "/api/cart/items/{jogo_id}", "Carrinho e Checkout", ["200", "401", "404", "422"]],
      ["post", "/api/cart/coupon", "Carrinho e Checkout", ["200", "401", "409", "422"]],
      ["delete", "/api/cart/coupon", "Carrinho e Checkout", ["200", "401"]],
      ["post", "/api/checkout", "Carrinho e Checkout", ["201", "200", "401", "402", "409", "422"]],
      ["get", "/api/orders", "Carrinho e Checkout", ["200", "401"]],
      ["get", "/api/orders/{id}", "Carrinho e Checkout", ["200", "401", "404"]],
      ["post", "/api/orders/{id}/pix/confirm", "Carrinho e Checkout", ["200", "401", "404", "409"]],
      ["get", "/api/library", "Biblioteca", ["200", "401"]],
    ];
    for (const [metodo, rota, tag, status] of rotas) {
      const op = schema.paths[rota]?.[metodo] as Op | undefined;
      expect(op, `${metodo.toUpperCase()} ${rota} ausente`).toBeDefined();
      expect(op!.tags, `${metodo} ${rota} na tag errada`).toEqual([tag]);
      expect(op!.description, `${metodo} ${rota} sem descrição`).toBeTruthy();
      expect(op!.security, `${metodo} ${rota} sem security`).toBeTruthy();
      for (const st of status) expect(op!.responses, `${metodo} ${rota} sem status ${st}`).toHaveProperty(st);
      const json = JSON.stringify(op);
      expect(json, `${metodo} ${rota} sem exemplos`).toMatch(/"example(s)?"/);
    }
  });
  it("o exemplo de /api/plans é o que a rota devolve sem login", async () => {
    const op = schema.paths["/api/plans"]?.get as unknown as {
      responses: Record<
        string,
        { content: Record<string, { examples: Record<string, { value: unknown }> }> }
      >;
    };
    const exemplo = op.responses["200"]!.content["application/json"]!.examples.visitante!.value;
    expect(exemplo).toEqual((await request(app.getHttpServer()).get("/api/plans")).body);
  });

  it("corpo do incidente gerado do incidentCreateSchema, com os padrões documentados", () => {
    const dto = (
      schema as unknown as {
        components: { schemas: Record<string, { properties: Record<string, Record<string, unknown>> }> };
      }
    ).components.schemas.IncidentCreateDto!;
    expect(dto.properties.segundos).toMatchObject({ default: 30, minimum: 1, maximum: 600 });
    expect(dto.properties.aviso_segundos!.description).toMatch(/padrão 30\)/);
    expect(dto.properties.atraso_ms!.description).toMatch(/padrão 3000\)/);
  });

  it("dias do aluguel documentados como 3, 7 ou 14 nos corpos de pedido", () => {
    const { schemas } = (
      schema as unknown as {
        components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
      }
    ).components;
    for (const dto of ["AddCartItemDto", "PatchCartItemDto", "RenewDto"]) {
      expect(schemas[dto]?.properties?.dias, dto).toMatchObject({ type: "integer", enum: [3, 7, 14] });
    }
  });

  it("rotas do aluguel (Etapa 4) documentadas, com status, exemplos e security", () => {
    type Op = {
      tags?: string[];
      description?: string;
      security?: unknown[];
      responses?: Record<string, unknown>;
    };
    const rotas: [string, string, string, string[]][] = [
      ["post", "/api/cart/items", "Carrinho e Checkout", ["201", "401", "404", "409", "422"]],
      ["patch", "/api/cart/items/{jogo_id}", "Carrinho e Checkout", ["200", "401", "404", "409", "422"]],
      ["get", "/api/rentals", "Aluguel", ["200", "401"]],
      ["get", "/api/rentals/{id}", "Aluguel", ["200", "401", "404"]],
      ["post", "/api/rentals/{id}/renew", "Aluguel", ["201", "401", "404", "409", "422"]],
      ["get", "/api/library", "Biblioteca", ["200", "401"]],
      ["post", "/api/library/{jogo_id}/play", "Biblioteca", ["200", "401", "403", "404", "422"]],
      ["get", "/api/games/{id}", "Catálogo", ["200", "401", "404"]],
    ];
    for (const [metodo, rota, tag, status] of rotas) {
      const op = schema.paths[rota]?.[metodo] as Op | undefined;
      expect(op, `${metodo.toUpperCase()} ${rota} ausente`).toBeDefined();
      expect(op!.tags, `${metodo} ${rota} na tag errada`).toEqual([tag]);
      expect(op!.description, `${metodo} ${rota} sem descrição`).toBeTruthy();
      expect(op!.security, `${metodo} ${rota} sem security`).toBeTruthy();
      for (const st of status) expect(op!.responses, `${metodo} ${rota} sem status ${st}`).toHaveProperty(st);
      expect(JSON.stringify(op), `${metodo} ${rota} sem exemplos`).toMatch(/"example(s)?"/);
    }
  });
  it("rotas da assinatura (Etapa 5) documentadas, com status, exemplos e security", () => {
    type Op = {
      tags?: string[];
      description?: string;
      security?: unknown[];
      responses?: Record<string, unknown>;
    };
    const rotas: [string, string, string, string[]][] = [
      ["get", "/api/plans", "Assinatura", ["200", "401"]],
      ["get", "/api/subscription", "Assinatura", ["200", "401", "404"]],
      ["post", "/api/subscription", "Assinatura", ["201", "401", "402", "409", "422"]],
      ["patch", "/api/subscription", "Assinatura", ["200", "401", "402", "404", "409", "422"]],
      ["delete", "/api/subscription", "Assinatura", ["200", "401", "404", "409"]],
      ["post", "/api/subscription/reactivate", "Assinatura", ["200", "401", "404", "409"]],
      ["put", "/api/subscription/card", "Assinatura", ["200", "401", "402", "404", "409", "422"]],
      ["post", "/api/subscription/retry", "Assinatura", ["200", "401", "402", "404", "409"]],
      ["get", "/api/subscription/charges", "Assinatura", ["200", "401"]],
      ["get", "/api/library", "Biblioteca", ["200", "401"]],
      ["post", "/api/library/{jogo_id}/play", "Biblioteca", ["200", "401", "403", "404", "422"]],
      ["get", "/api/games", "Catálogo", ["200", "422"]],
      ["get", "/api/games/{id}", "Catálogo", ["200", "404"]],
    ];
    for (const [metodo, rota, tag, status] of rotas) {
      const op = schema.paths[rota]?.[metodo] as Op | undefined;
      expect(op, `${metodo.toUpperCase()} ${rota} ausente`).toBeDefined();
      expect(op!.tags, `${metodo} ${rota} na tag errada`).toEqual([tag]);
      expect(op!.description, `${metodo} ${rota} sem descrição`).toBeTruthy();
      for (const st of status) expect(op!.responses, `${metodo} ${rota} sem status ${st}`).toHaveProperty(st);
      expect(JSON.stringify(op), `${metodo} ${rota} sem exemplos`).toMatch(/"example(s)?"/);
      if (tag === "Assinatura") expect(op!.security, `${metodo} ${rota} sem security`).toBeTruthy();
    }
  });
  it("rotas da área do usuário (Etapa 6) documentadas, com status, exemplos e security", () => {
    type Op = {
      tags?: string[];
      description?: string;
      security?: unknown[];
      responses?: Record<string, unknown>;
      requestBody?: { content?: Record<string, unknown> };
    };
    const rotas: [string, string, string, string[]][] = [
      ["get", "/api/profile", "Perfil", ["200", "401"]],
      ["patch", "/api/profile", "Perfil", ["200", "401", "422"]],
      ["post", "/api/profile/avatar", "Perfil", ["200", "401", "413", "422"]],
      ["get", "/api/profile/avatar", "Perfil", ["200", "401", "404"]],
      ["delete", "/api/profile/avatar", "Perfil", ["204", "401"]],
      ["get", "/api/profile/history", "Perfil", ["200", "401", "422"]],
      ["get", "/api/wishlist", "Lista de desejos", ["200", "401"]],
      ["post", "/api/wishlist", "Lista de desejos", ["201", "401", "404", "409", "422"]],
      ["put", "/api/wishlist/order", "Lista de desejos", ["200", "401", "422"]],
      ["delete", "/api/wishlist/{jogo_id}", "Lista de desejos", ["204", "401", "404", "422"]],
      ["get", "/api/games", "Catálogo", ["200", "422"]],
      ["get", "/api/games/{id}", "Catálogo", ["200", "404"]],
      ["get", "/api/home", "Catálogo", ["200"]],
      ["get", "/api/auth/me", "Autenticação", ["200", "401"]],
    ];
    const faltas: string[] = [];
    for (const [metodo, rota, tag, status] of rotas) {
      const op = schema.paths[rota]?.[metodo] as Op | undefined;
      if (!op) {
        faltas.push(`${metodo.toUpperCase()} ${rota} ausente`);
        continue;
      }
      if (!op.tags?.includes(tag)) faltas.push(`${metodo} ${rota} fora da tag ${tag}`);
      if (!op.description) faltas.push(`${metodo} ${rota} sem descrição`);
      for (const st of status)
        if (!(st in (op.responses ?? {}))) faltas.push(`${metodo} ${rota} sem status ${st}`);
      if (!/"example(s)?"/.test(JSON.stringify(op))) faltas.push(`${metodo} ${rota} sem exemplos`);
      if (tag !== "Catálogo" && !op.security) faltas.push(`${metodo} ${rota} sem security`);
    }
    expect(faltas).toEqual([]);
    const upload = schema.paths["/api/profile/avatar"]?.post as Op | undefined;
    expect(Object.keys(upload?.requestBody?.content ?? {})).toContain("multipart/form-data");
  });
});
