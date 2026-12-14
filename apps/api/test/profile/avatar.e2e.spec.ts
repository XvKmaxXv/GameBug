import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import multer from "multer";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")];

/** Cabeçalho válido completado com zeros até o tamanho desejado. */
const arquivo = (cab: number[], tamanho: number) => {
  const b = Buffer.alloc(tamanho);
  Buffer.from(cab).copy(b);
  return b;
};

describe("avatar (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    token = (await login(server, "qa_user")).accessToken;
  });

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const envia = (buf: Buffer, nome = "foto.png", tipo = "image/png", campo = "arquivo") =>
    auth(request(server).post("/api/profile/avatar")).attach(campo, buf, {
      filename: nome,
      contentType: tipo,
    });
  const obtem = () =>
    auth(request(server).get("/api/profile/avatar"))
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on("data", (c: Buffer) => partes.push(c));
        res.on("end", () => cb(null, Buffer.concat(partes)));
      });

  it("PNG de 1 KB: 200, GET devolve os mesmos bytes, me traz tem_avatar", async () => {
    const png = arquivo(PNG, 1024);
    const r = await envia(png);
    expect(r.status).toBe(200);
    expect(r.body.tem_avatar).toBe(true);
    const g = await obtem();
    expect(g.status).toBe(200);
    expect(g.headers["content-type"]).toContain("image/png");
    expect(g.headers["cache-control"]).toBe("no-store");
    expect(Buffer.compare(g.body as Buffer, png)).toBe(0);
    const me = await auth(request(server).get("/api/auth/me"));
    expect(me.body.usuario.tem_avatar).toBe(true);
  });

  it("borda de 1 MB: exato 200, um byte a mais 422", async () => {
    expect((await envia(arquivo(PNG, 1_048_576))).status).toBe(200);
    const r = await envia(arquivo(PNG, 1_048_577));
    expect(r.status).toBe(422);
    expect(r.body.detail).toBe("Os dados enviados são inválidos.");
    expect(r.body.errors).toEqual([{ campo: "arquivo", mensagem: "A imagem deve ter no máximo 1 MB." }]);
  });

  it("tipo pela assinatura, não pelo nome nem pelo Content-Type", async () => {
    const texto = await envia(Buffer.from("isto não é imagem"), "foto.png", "image/png");
    expect(texto.status).toBe(422);
    expect(texto.body.errors).toEqual([
      { campo: "arquivo", mensagem: "Envie uma imagem PNG, JPEG ou WebP." },
    ]);
    const jpeg = await envia(arquivo(JPEG, 512), "foto.txt", "text/plain");
    expect(jpeg.status).toBe(200);
    expect((await obtem()).headers["content-type"]).toContain("image/jpeg");
  });

  it("sem arquivo: JSON, multipart vazio e campo errado dão 422 'Escolha uma imagem.'", async () => {
    const esperado = [{ campo: "arquivo", mensagem: "Escolha uma imagem." }];
    const json = await auth(request(server).post("/api/profile/avatar")).send({ a: 1 });
    expect(json.status).toBe(422);
    expect(json.body.errors).toEqual(esperado);
    const vazio = await auth(request(server).post("/api/profile/avatar")).field("x", "y");
    expect(vazio.status).toBe(422);
    expect(vazio.body.errors).toEqual(esperado);
    const outro = await envia(arquivo(PNG, 100), "foto.png", "image/png", "foto");
    expect(outro.status).toBe(422);
    expect(outro.body.errors).toEqual(esperado);
  });

  it("campos de texto: até 5 pequenos passam; 6, ou um de mais de 1 KB, dão 422 'Escolha uma imagem.'", async () => {
    const esperado = [{ campo: "arquivo", mensagem: "Escolha uma imagem." }];
    const comCampos = (n: number, valor = "v") => {
      let r = auth(request(server).post("/api/profile/avatar"));
      for (let i = 0; i < n; i++) r = r.field(`c${i}`, valor);
      return r.attach("arquivo", arquivo(PNG, 100), { filename: "a.png", contentType: "image/png" });
    };
    expect((await comCampos(5)).status).toBe(200);
    for (const r of [await comCampos(6), await comCampos(1, "x".repeat(1025))]) {
      expect(r.status, r.text).toBe(422);
      expect(r.body.errors).toEqual(esperado);
    }
  });

  it("erro interno do armazenamento: 500, e não 422", async () => {
    const proto = Object.getPrototypeOf(multer.memoryStorage()) as {
      _handleFile: (req: unknown, file: unknown, cb: (err: Error) => void) => void;
    };
    const espiao = vi.spyOn(proto, "_handleFile").mockImplementation((_req, _file, cb) => {
      cb(new Error("falha interna simulada"));
    });
    try {
      const r = await envia(arquivo(PNG, 100));
      expect(r.status, r.text).toBe(500);
    } finally {
      espiao.mockRestore();
    }
  });

  it("texto de 2 MB: o tamanho é conferido antes do tipo", async () => {
    const r = await envia(Buffer.alloc(2 * 1_048_576, 0x61), "a.png", "image/png");
    expect(r.status).toBe(422);
    expect(r.body.errors[0].mensagem).toBe("A imagem deve ter no máximo 1 MB.");
  });

  it("10.485.761 bytes: 413 em problem+json", async () => {
    const r = await envia(arquivo(PNG, 10_485_761));
    expect(r.status).toBe(413);
    expect(r.headers["content-type"]).toContain("application/problem+json");
    expect(r.body.detail).toBe("O arquivo passa do limite de envio (10 MB).");
  });

  it("trocar a imagem: o GET responde o tipo novo", async () => {
    await envia(arquivo(PNG, 100));
    expect((await envia(arquivo(WEBP, 100), "a.webp", "image/webp")).status).toBe(200);
    expect((await obtem()).headers["content-type"]).toContain("image/webp");
  });

  it("DELETE: 204, GET 404, DELETE de novo 204", async () => {
    await envia(arquivo(PNG, 100));
    expect((await auth(request(server).delete("/api/profile/avatar"))).status).toBe(204);
    const g = await auth(request(server).get("/api/profile/avatar"));
    expect(g.status).toBe(404);
    expect(g.body.detail).toBe("Você não tem foto de perfil.");
    expect((await auth(request(server).delete("/api/profile/avatar"))).status).toBe(204);
  });

  it("o reset apaga o avatar", async () => {
    await envia(arquivo(PNG, 100));
    await auth(request(server).post("/api/test/reset")).expect(200);
    expect((await auth(request(server).get("/api/profile/avatar"))).status).toBe(404);
  });

  it("sem login: 401 nas três rotas", async () => {
    expect(
      (await request(server).post("/api/profile/avatar").attach("arquivo", arquivo(PNG, 10), "a.png")).status,
    ).toBe(401);
    expect((await request(server).get("/api/profile/avatar")).status).toBe(401);
    expect((await request(server).delete("/api/profile/avatar")).status).toBe(401);
  });
});
