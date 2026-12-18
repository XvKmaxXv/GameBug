import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "./create-test-app";
import { FIXED_TABLES, testDatabaseUrl, truncateAll } from "./db";
import { login } from "./login";

describe("banco dos testes", () => {
  it("o endereço padrão usa 127.0.0.1, e não localhost (conexão nova do pool em ~2 s no Windows)", () => {
    const anterior = process.env.TEST_DATABASE_URL;
    delete process.env.TEST_DATABASE_URL;
    try {
      expect(new URL(testDatabaseUrl()).hostname).toBe("127.0.0.1");
    } finally {
      if (anterior !== undefined) process.env.TEST_DATABASE_URL = anterior;
    }
  });
});

describe("truncateAll", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  const linhas = async (tabela: string) =>
    (await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "public"."${tabela}"`))[0]!
      .n;

  it("as tabelas fixas existem todas no banco", async () => {
    const tabelas = (
      await prisma.$queryRaw<
        { tablename: string }[]
      >`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    ).map((t) => t.tablename);
    for (const t of FIXED_TABLES) expect(tabelas, t).toContain(t);
  });

  it("apaga os dados das sessões e preserva o catálogo fixo", async () => {
    await login(app.getHttpServer(), "qa_user");
    expect(await prisma.testSession.count()).toBeGreaterThan(0);
    await truncateAll(prisma);
    expect(await prisma.testSession.count()).toBe(0);
    for (const t of FIXED_TABLES) expect(await linhas(t), t).toBeGreaterThan(0);
  });
});
