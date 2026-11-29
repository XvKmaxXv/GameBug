import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CatalogSeedService } from "../../src/catalog/catalog-seed.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

describe("carga do catálogo", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  it("carga cria 40 jogos com gêneros, plataformas e avaliações fixas", async () => {
    await truncateAll(prisma);
    // O truncate preserva o catálogo; aqui ele é apagado de propósito para testar a carga do zero.
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "fixed_reviews", "game_genres", "game_platforms", "games", "genres", "platforms" CASCADE',
    );
    await app.get(CatalogSeedService).load();
    expect(await prisma.game.count()).toBe(40);
    expect(await prisma.genre.count()).toBe(8);
    expect(await prisma.platform.count()).toBe(4);
    const jogo = await prisma.game.findUniqueOrThrow({
      where: { slug: "estrela-de-ferro" },
      include: { genres: true, platforms: true },
    });
    expect(jogo.genres.length).toBeGreaterThan(0);
    expect(jogo.platforms.length).toBeGreaterThan(0);
    expect(jogo.searchText).toBe(jogo.searchText.toLowerCase());
    expect(jogo.searchText).not.toMatch(/[áàãâéêíóôõúç]/);
    expect(await prisma.fixedReview.count()).toBeGreaterThanOrEqual(120);
  });

  it("rodar duas vezes não duplica", async () => {
    const seed = app.get(CatalogSeedService);
    await seed.load();
    await seed.load();
    expect(await prisma.game.count()).toBe(40);
    expect(await prisma.gameGenre.count()).toBe(
      (await prisma.game.findMany({ include: { genres: true } })).reduce((n, g) => n + g.genres.length, 0),
    );
    const antes = await prisma.fixedReview.count();
    await seed.load();
    expect(await prisma.fixedReview.count()).toBe(antes);
  });
});
