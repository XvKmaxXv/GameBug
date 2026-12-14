import { Body, Controller, Get, Module, Post } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { InvalidSeedError } from "../src/sessions/errors";
import { createTestApp } from "./helpers/create-test-app";

class EcoDto extends createZodDto(z.object({ nome: z.string().min(2), idade: z.number().int() })) {}

/** Rotas só de teste, para exercitar o filtro de erros. */
@Controller("teste-erros")
class ErrosController {
  @Post("eco")
  eco(@Body() body: EcoDto) {
    return body;
  }

  @Get("explode")
  explode(): never {
    throw new Error("segredo interno que não pode vazar");
  }

  @Get("seed-invalida")
  seedInvalida(): never {
    throw new InvalidSeedError("A seed só pode ter letras, números, _ e -.");
  }
}

@Module({ controllers: [ErrosController] })
class ErrosModule {}

describe("erros em Problem Details", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp({ extraImports: [ErrosModule] });
  });
  afterAll(async () => app.close());

  it("rota inexistente devolve problem+json em pt-BR", async () => {
    const r = await request(app.getHttpServer()).get("/api/nao-existe");
    expect(r.status).toBe(404);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({ type: "about:blank", status: 404, title: "Não encontrado" });
    expect(r.body.detail).toMatch(/não encontrad/i);
  });

  it("validação inválida responde 422 com a lista de erros", async () => {
    const r = await request(app.getHttpServer()).post("/api/teste-erros/eco").send({ nome: "a" });
    expect(r.status).toBe(422);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({ status: 422, title: "Dados inválidos" });
    const campos = (r.body.errors as { campo: string; mensagem: string }[]).map((e) => e.campo).sort();
    expect(campos).toEqual(["idade", "nome"]);
  });

  it("mensagens padrão do Zod saem em pt-BR", async () => {
    const r = await request(app.getHttpServer()).post("/api/teste-erros/eco").send({ nome: 5 });
    expect(r.status).toBe(422);
    expect(r.body.errors).toEqual([
      { campo: "nome", mensagem: "Tipo inválido: esperado texto." },
      { campo: "idade", mensagem: "Campo obrigatório." },
    ]);
  });

  it("schema do pacote shared sem mensagem própria também sai em pt-BR (mesma instância do zod)", async () => {
    // loginRequestSchema não tem mensagem para o corpo que não é objeto: vale o mapa global.
    const r = await request(app.getHttpServer()).post("/api/auth/login").send([]);
    expect(r.status).toBe(422);
    expect(r.body.errors).toEqual([{ campo: "(corpo)", mensagem: "Tipo inválido: esperado objeto." }]);
  });

  it("corpo válido passa", async () => {
    const r = await request(app.getHttpServer()).post("/api/teste-erros/eco").send({ nome: "ab", idade: 3 });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ nome: "ab", idade: 3 });
  });

  it("JSON malformado responde 400 em problem+json", async () => {
    const r = await request(app.getHttpServer())
      .post("/api/teste-erros/eco")
      .set("content-type", "application/json")
      .send("{ruim");
    expect(r.status).toBe(400);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({ status: 400, title: "Requisição inválida" });
  });

  it("erro inesperado responde 500 sem vazar detalhes internos", async () => {
    const r = await request(app.getHttpServer()).get("/api/teste-erros/explode");
    expect(r.status).toBe(500);
    expect(r.body).toMatchObject({ status: 500, title: "Erro interno" });
    expect(JSON.stringify(r.body)).not.toContain("segredo");
  });

  it("corpo grande demais responde 413 em problem+json, não 500", async () => {
    const r = await request(app.getHttpServer())
      .post("/api/teste-erros/eco")
      .set("content-type", "application/json")
      .send(JSON.stringify({ nome: "x".repeat(200_000), idade: 1 }));
    expect(r.status).toBe(413);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({
      status: 413,
      title: "Conteúdo grande demais",
      detail: "O corpo da requisição é grande demais.",
    });
  });

  it("charset não suportado responde 415 em problem+json, não 500", async () => {
    const r = await request(app.getHttpServer())
      .post("/api/teste-erros/eco")
      .set("content-type", "application/json; charset=foo")
      .send('{"nome":"ab","idade":1}');
    expect(r.status).toBe(415);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({
      status: 415,
      title: "Tipo de conteúdo não suportado",
      detail: "Tipo de conteúdo ou charset não suportado.",
    });
  });

  it("seed inválida responde 422 com o campo seed", async () => {
    const r = await request(app.getHttpServer()).get("/api/teste-erros/seed-invalida");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({
      status: 422,
      title: "Dados inválidos",
      detail: "A seed só pode ter letras, números, _ e -.",
      errors: [{ campo: "seed", mensagem: "A seed só pode ter letras, números, _ e -." }],
    });
  });
});
