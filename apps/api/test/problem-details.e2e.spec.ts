import { Body, Controller, Get, Module, Post } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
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
});
