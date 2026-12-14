import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BUG_CATALOG, BUG_PACKS } from "../src/bugs/bugs.module";
import { BugCatalog } from "../src/bugs/catalog";
import { tokenFor } from "../src/bugs/opaque";
import { PrismaService } from "../src/prisma/prisma.service";
import { CurrentSessionGuard } from "../src/sessions/current-session.guard";
import { createTestApp } from "./helpers/create-test-app";
import { EMPTY_PACKS } from "./helpers/db";
import { truncateAll } from "./helpers/db";
import { fakeSessionGuard } from "./helpers/session-auth";

const catalogo = new BugCatalog();
catalogo.register({
  code: "BUG_TELA",
  area: "layout",
  type: "visual",
  severity: "baixa",
  description: "Variação de tela",
  symptom: "Layout: variação de tela",
  frontend: true,
  scope: "sessao",
  presentationId: "fedcba9876543210",
});

describe("GET /api/session/flags", () => {
  let app: INestApplication;
  const auth = fakeSessionGuard(() => app);

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) =>
        b
          .overrideGuard(CurrentSessionGuard)
          .useValue(auth.guard)
          .overrideProvider(BUG_CATALOG)
          .useValue(catalogo)
          .overrideProvider(BUG_PACKS)
          .useValue(EMPTY_PACKS),
    });
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  async function sessaoCom(activeBugs: string[]) {
    const s = await app.get(PrismaService).testSession.create({
      data: { username: "visual_bug_user", activeBugs, nonce: "0123456789abcdef", lastSeenAt: new Date() },
    });
    auth.use(s);
    return s;
  }

  it("flags: 32 tokens e o nonce da sessão", async () => {
    await sessaoCom([]);
    const r = await request(app.getHttpServer()).get("/api/session/flags");
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["nonce", "tokens"]);
    expect(r.body.nonce).toBe("0123456789abcdef");
    expect(r.body.tokens).toHaveLength(32);
  });

  it("contém o token do bug de frontend ativo, sem o código", async () => {
    await sessaoCom(["BUG_TELA"]);
    const r = await request(app.getHttpServer()).get("/api/session/flags");
    expect(r.body.tokens).toContain(tokenFor("0123456789abcdef", "fedcba9876543210"));
    expect(r.text).not.toMatch(/BUG/);
  });

  it("descrição neutra no Swagger, sem mencionar bugs", async () => {
    const schema = (await request(app.getHttpServer()).get("/api/openapi.json")).body;
    const op = schema.paths["/api/session/flags"].get;
    expect(op.tags).toEqual(["Sistema"]);
    expect(op.description).toMatch(/Configuração de apresentação da sessão/);
    expect(JSON.stringify(op).toLowerCase()).not.toMatch(/bug/);
  });
});

describe("GET /api/session/flags com BUGS_ENABLED=false", () => {
  let app: INestApplication;
  const auth = fakeSessionGuard(() => app);

  beforeAll(async () => {
    app = await createTestApp({
      env: { BUGS_ENABLED: "false" },
      configure: (b) =>
        b
          .overrideGuard(CurrentSessionGuard)
          .useValue(auth.guard)
          .overrideProvider(BUG_CATALOG)
          .useValue(catalogo)
          .overrideProvider(BUG_PACKS)
          .useValue(EMPTY_PACKS),
    });
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("sessão criada antes do restart, ainda com o bug gravado: o BUGS_ENABLED=false atual vence", async () => {
    const s = await app.get(PrismaService).testSession.create({
      data: {
        username: "visual_bug_user",
        activeBugs: ["BUG_TELA"],
        nonce: "0123456789abcdef",
        lastSeenAt: new Date(),
      },
    });
    auth.use(s);
    const r = await request(app.getHttpServer()).get("/api/session/flags");
    expect(r.status).toBe(200);
    expect(r.body.tokens).toHaveLength(32);
    expect(r.body.tokens).not.toContain(tokenFor("0123456789abcdef", "fedcba9876543210"));
  });
});
