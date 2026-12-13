import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SandboxRegistry } from "../../src/sandbox/sandbox.registry";
import { SessionsService } from "../../src/sessions/sessions.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

describe("SandboxRegistry", () => {
  let app: INestApplication;
  let registry: SandboxRegistry;
  let sessions: SessionsService;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    registry = app.get(SandboxRegistry);
    sessions = app.get(SessionsService);
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("reset chama os handlers em ordem e grava evento", async () => {
    const chamadas: string[] = [];
    registry.register("carrinho", (s) => {
      chamadas.push(`carrinho:${s.username}`);
      return Promise.resolve();
    });
    registry.register("biblioteca", (s) => {
      chamadas.push(`biblioteca:${s.username}`);
      return Promise.resolve();
    });

    const session = await sessions.create("qa_user");
    const nomes = await registry.reset(session);

    // "perfil" (estado do perfil, importado pela autenticação), "compras" (estado da compra, importado pelo catálogo), "assinatura" (importada pelo catálogo) , "avaliacoes" (catálogo) "lista_desejos" (lista de desejos) e "notificacoes" (notificações) são registrados na subida; os do teste vêm depois, na ordem de registro.
    expect(nomes).toEqual([
      "perfil",
      "compras",
      "assinatura",
      "avaliacoes",
      "lista_desejos",
      "notificacoes",
      "carrinho",
      "biblioteca",
    ]);
    expect(chamadas).toEqual(["carrinho:qa_user", "biblioteca:qa_user"]);
    // Só os de reset: o login grava também o evento da área de autenticação.
    const eventos = await prisma.sessionEvent.findMany({
      where: { sessionId: session.id, kind: "sandbox_reset" },
    });
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      kind: "sandbox_reset",
      data: {
        handlers: [
          "perfil",
          "compras",
          "assinatura",
          "avaliacoes",
          "lista_desejos",
          "notificacoes",
          "carrinho",
          "biblioteca",
        ],
      },
    });
  });

  it("handler duplicado falha", () => {
    registry.register("teste", () => Promise.resolve());
    expect(() => registry.register("teste", () => Promise.resolve())).toThrow(/teste/);
  });
});

describe("SandboxRegistry só com os handlers das áreas", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("reset devolve os handlers registrados pelas áreas e grava o evento", async () => {
    const session = await app.get(SessionsService).create("qa_user");
    expect(await app.get(SandboxRegistry).reset(session)).toEqual([
      "perfil",
      "compras",
      "assinatura",
      "avaliacoes",
      "lista_desejos",
      "notificacoes",
    ]);
    const eventos = await app
      .get(PrismaService)
      .sessionEvent.findMany({ where: { sessionId: session.id, kind: "sandbox_reset" } });
    expect(eventos).toHaveLength(1);
  });
});
