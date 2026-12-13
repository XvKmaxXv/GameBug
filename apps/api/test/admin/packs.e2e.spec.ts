import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { PACKS } from "../../src/bugs/packs";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { adminCookie } from "../helpers/admin";

type Server = ReturnType<INestApplication["getHttpServer"]>;

describe("admin: pacotes de bugs", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let cookie: string;

  const get = () => request(server).get("/api/admin/packs").set("Cookie", cookie);
  const post = (body: object) => request(server).post("/api/admin/packs").set("Cookie", cookie).send(body);
  const put = (nome: string, body: object) =>
    request(server).put(`/api/admin/packs/${nome}`).set("Cookie", cookie).send(body);
  const del = (nome: string) => request(server).delete(`/api/admin/packs/${nome}`).set("Cookie", cookie);

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    cookie = await adminCookie(server);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("GET lista os 9 fixos na ordem dos pacotes, com o usuário, e nenhum próprio", async () => {
    const r = await get();
    expect(r.status, r.text).toBe(200);
    expect((r.body.fixos as { nome: string }[]).map((p) => p.nome)).toEqual(Object.keys(PACKS));
    expect(r.body.fixos).toHaveLength(9);
    expect(r.body.fixos[1]).toEqual({
      nome: "checkout",
      usuario: "checkout_bug_user",
      bugs: [...PACKS.checkout].sort(),
    });
    expect(r.body.proprios).toEqual([]);
  });

  it("POST cria com os bugs ordenados e o GET lista os próprios por nome", async () => {
    const r = await post({ nome: "meu_pacote", bugs: ["CHK_TOTAL_CENTAVO", "CAT_BUSCA_LENTA"] });
    expect(r.status, r.text).toBe(201);
    expect(r.body).toMatchObject({
      nome: "meu_pacote",
      bugs: ["CAT_BUSCA_LENTA", "CHK_TOTAL_CENTAVO"],
      usuarios: [],
    });
    expect(Number.isNaN(Date.parse(r.body.criado_em))).toBe(false);
    expect((await post({ nome: "abc", bugs: ["CAT_BUSCA_LENTA"] })).status).toBe(201);
    expect(((await get()).body.proprios as { nome: string }[]).map((p) => p.nome)).toEqual([
      "abc",
      "meu_pacote",
    ]);
  });

  it.each(["Ab", "1abc", "a".repeat(31)])("nome fora do padrão (%s) → 422", async (nome) => {
    const r = await post({ nome, bugs: ["CAT_BUSCA_LENTA"] });
    expect(r.status).toBe(422);
    expect((r.body.errors as { campo: string }[]).map((e) => e.campo)).toContain("nome");
  });

  it("nome de pacote fixo ou de outro próprio → 409", async () => {
    const fixo = await post({ nome: "checkout", bugs: ["CAT_BUSCA_LENTA"] });
    expect(fixo.status).toBe(409);
    expect(fixo.body.detail).toBe("Já existe um pacote com esse nome.");
    expect((await post({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"] })).status).toBe(201);
    const repetido = await post({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"] });
    expect(repetido.status).toBe(409);
    expect(repetido.body.detail).toBe("Já existe um pacote com esse nome.");
  });

  it("bugs vazios, repetidos, inexistentes ou de escopo conta → 422", async () => {
    expect((await post({ nome: "meu_pacote", bugs: [] })).status).toBe(422);

    const repetido = await post({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA", "CAT_BUSCA_LENTA"] });
    expect(repetido.status).toBe(422);
    expect(repetido.body.detail).toBe("Bug repetido: CAT_BUSCA_LENTA.");

    const inexistente = await post({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA", "NAO_EXISTE"] });
    expect(inexistente.status).toBe(422);
    expect(inexistente.body.detail).toBe("Bug inexistente ou fora do escopo de sessão: NAO_EXISTE.");

    const conta = await post({ nome: "meu_pacote", bugs: ["AUTH_EMAIL_DUPLICADO"] });
    expect(conta.status).toBe(422);
    expect(conta.body.detail).toBe("Bug inexistente ou fora do escopo de sessão: AUTH_EMAIL_DUPLICADO.");

    // O primeiro inválido, na ordem da lista.
    const primeiro = await post({ nome: "meu_pacote", bugs: ["X_1", "CAT_BUSCA_LENTA", "CAT_BUSCA_LENTA"] });
    expect(primeiro.body.detail).toBe("Bug inexistente ou fora do escopo de sessão: X_1.");

    // O corpo vem antes do conflito de nome.
    expect((await post({ nome: "checkout", bugs: ["NAO_EXISTE"] })).status).toBe(422);
    expect(await prisma.customPack.count()).toBe(0);
  });

  it("o limite é de 74 bugs: 74 → 201; 75 → 422 pela lista cheia", async () => {
    const todos = CATALOG.drawableCodes();
    expect(todos).toHaveLength(74);
    const ok = await post({ nome: "todos_bugs", bugs: todos });
    expect(ok.status, ok.text).toBe(201);
    expect(ok.body.bugs).toHaveLength(74);

    const demais = await post({ nome: "bugs_demais", bugs: [...todos, "AUTH_EMAIL_DUPLICADO"] });
    expect(demais.status).toBe(422);
    expect((demais.body.errors as { campo: string }[]).map((e) => e.campo)).toContain("bugs");
    expect(await prisma.customPack.count()).toBe(1);
  });

  it("PUT troca os bugs; fixo → 403; inexistente → 404; corpo inválido → 422", async () => {
    await post({ nome: "meu_pacote", bugs: ["CHK_TOTAL_CENTAVO", "CAT_BUSCA_LENTA"] });
    const r = await put("meu_pacote", { bugs: ["CAT_BUSCA_LENTA"] });
    expect(r.status, r.text).toBe(200);
    expect(r.body).toMatchObject({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"], usuarios: [] });

    const fixo = await put("checkout", { bugs: ["CAT_BUSCA_LENTA"] });
    expect(fixo.status).toBe(403);
    expect(fixo.body.detail).toBe("Pacotes fixos não podem ser alterados.");

    const nao = await put("nao_tem", { bugs: ["CAT_BUSCA_LENTA"] });
    expect(nao.status).toBe(404);
    expect(nao.body.detail).toBe("Pacote não encontrado.");

    expect((await put("checkout", { bugs: [] })).status).toBe(422);
    expect((await put("meu_pacote", { bugs: ["CAT_BUSCA_LENTA"], nome: "x" })).status).toBe(422);
  });

  it("DELETE: em uso → 409 com o primeiro usuário; sem usuário → 204; fixo → 403; inexistente → 404", async () => {
    await post({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"] });
    for (const usuario of ["u_teste", "z_teste"]) {
      const u = await request(server)
        .post("/api/admin/users")
        .set("Cookie", cookie)
        .send({ usuario, pacote: "meu_pacote" });
      expect(u.status, u.text).toBe(201);
    }
    expect((await get()).body.proprios[0].usuarios).toEqual(["u_teste", "z_teste"]);

    const emUso = await del("meu_pacote");
    expect(emUso.status).toBe(409);
    expect(emUso.body.detail).toBe("Pacote em uso por u_teste.");

    await prisma.customUser.deleteMany();
    expect((await del("meu_pacote")).status).toBe(204);
    expect(await prisma.customPack.count()).toBe(0);
    expect((await del("meu_pacote")).status).toBe(404);

    const fixo = await del("auth");
    expect(fixo.status).toBe(403);
    expect(fixo.body.detail).toBe("Pacotes fixos não podem ser alterados.");
  });

  it("sem o cookie do admin → 401 em todas", async () => {
    const semCookie = [
      request(server).get("/api/admin/packs"),
      request(server)
        .post("/api/admin/packs")
        .send({ nome: "meu_pacote", bugs: ["CAT_BUSCA_LENTA"] }),
      request(server)
        .put("/api/admin/packs/meu_pacote")
        .send({ bugs: ["CAT_BUSCA_LENTA"] }),
      request(server).delete("/api/admin/packs/meu_pacote"),
    ];
    for (const r of await Promise.all(semCookie)) {
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    }
  });
});
