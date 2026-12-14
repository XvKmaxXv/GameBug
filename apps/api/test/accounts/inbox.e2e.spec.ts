import type { INestApplication } from "@nestjs/common";
import { inboxMessageSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { InboxService } from "../../src/inbox/inbox.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

describe("caixa de e-mail", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let inbox: InboxService;

  const enviar = (to: string, subject = "Assunto", sentAt = new Date()) =>
    inbox.send({ to, subject, bodyText: "corpo", bodyHtml: "<p>corpo</p>", links: [], code: null, sentAt });

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    inbox = app.get(InboxService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it.each([[{}], [{ to: "" }], [{ to: "nao-e-email" }]])("to inválido %o → 422", async (query) => {
    const r = await request(server).get("/api/inbox").query(query);
    expect(r.status).toBe(422);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
  });

  it("destinatário sem mensagens → 200 com lista vazia", async () => {
    const r = await request(server).get("/api/inbox").query({ to: "vazio@exemplo.test" });
    expect(r.status).toBe(200);
    expect(r.body).toEqual([]);
  });

  it.each(["6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b", "nao-e-uuid"])(
    "mensagem inexistente (%s) → 404",
    async (id) => {
      expect((await request(server).get(`/api/inbox/${id}`)).status).toBe(404);
      expect((await request(server).post(`/api/inbox/${id}/read`)).status).toBe(404);
    },
  );

  it("lista da mais nova para a mais antiga, sem diferenciar maiúsculas", async () => {
    await enviar("Ana@Exemplo.test", "primeiro", new Date("2026-01-10T12:00:00Z"));
    await enviar("ana@exemplo.test", "segundo", new Date("2026-01-10T13:00:00Z"));
    await enviar("outra@exemplo.test", "de outra pessoa");
    const r = await request(server).get("/api/inbox").query({ to: "ANA@exemplo.test" });
    expect(r.status).toBe(200);
    expect((r.body as { assunto: string }[]).map((m) => m.assunto)).toEqual(["segundo", "primeiro"]);
    for (const m of r.body) expect(inboxMessageSchema.safeParse(m).success).toBe(true);
    expect(r.body[1].para).toBe("Ana@Exemplo.test");
  });

  it("ordem de chegada, não a data do relógio da conta (relógio adiantado e depois voltado)", async () => {
    const prisma = app.get(PrismaService);
    const adiantado = await enviar(
      "rel@exemplo.test",
      "com o relógio adiantado",
      new Date("2027-05-01T12:00:00Z"),
    );
    const depois = await enviar(
      "rel@exemplo.test",
      "depois de voltar o relógio",
      new Date("2026-01-10T12:00:00Z"),
    );
    // Chegadas com 1 s de diferença, sem depender de dois INSERTs caírem em milissegundos diferentes.
    await prisma.inboxMessage.update({
      where: { id: adiantado.id },
      data: { createdAt: new Date(Date.now() - 1000) },
    });
    await prisma.inboxMessage.update({ where: { id: depois.id }, data: { createdAt: new Date() } });
    const r = await request(server).get("/api/inbox").query({ to: "rel@exemplo.test" });
    expect((r.body as { assunto: string }[]).map((m) => m.assunto)).toEqual([
      "depois de voltar o relógio",
      "com o relógio adiantado",
    ]);
  });

  it("ler, marcar como lida e limpar", async () => {
    const m = await enviar("ler@exemplo.test");
    const lida = await request(server).get(`/api/inbox/${m.id}`);
    expect(lida.status).toBe(200);
    expect(lida.body).toMatchObject({ id: m.id, assunto: "Assunto", lido: false });
    expect((await request(server).post(`/api/inbox/${m.id}/read`)).status).toBe(204);
    expect((await request(server).get(`/api/inbox/${m.id}`)).body.lido).toBe(true);
    expect((await request(server).delete("/api/inbox").query({ to: "LER@exemplo.test" })).status).toBe(204);
    expect((await request(server).get("/api/inbox").query({ to: "ler@exemplo.test" })).body).toEqual([]);
  });

  it("limpar sem to → 422", async () => {
    expect((await request(server).delete("/api/inbox")).status).toBe(422);
  });
});
