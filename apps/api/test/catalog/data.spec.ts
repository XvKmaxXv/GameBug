import { describe, expect, it } from "vitest";
import { FIXED_REVIEWS } from "../../src/catalog/data/reviews";
import { GAMES } from "../../src/catalog/data/games";
import { GENRES } from "../../src/catalog/data/genres";
import { PLATFORMS } from "../../src/catalog/data/platforms";

const media = (gameId: number) => {
  const notas = FIXED_REVIEWS.filter((r) => r.gameId === gameId).map((r) => r.nota);
  return Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10;
};

describe("dados fixos do catálogo", () => {
  it("8 gêneros e 4 plataformas com os ids do spec", () => {
    expect(GENRES.map((g) => g.id)).toEqual([
      "acao",
      "aventura",
      "rpg",
      "estrategia",
      "corrida",
      "esporte",
      "puzzle",
      "terror",
    ]);
    expect(PLATFORMS.map((p) => p.id)).toEqual(["pc", "console", "portatil", "celular"]);
  });

  it("40 jogos com ids 1..40, slugs e nomes únicos", () => {
    expect(GAMES).toHaveLength(40);
    expect(GAMES.map((g) => g.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(new Set(GAMES.map((g) => g.slug)).size).toBe(40);
    expect(new Set(GAMES.map((g) => g.nome)).size).toBe(40);
    for (const g of GAMES) expect(g.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("gêneros, plataformas e classificação válidos", () => {
    const generos = new Set(GENRES.map((g) => g.id));
    const plataformas = new Set(PLATFORMS.map((p) => p.id));
    for (const g of GAMES) {
      expect(g.generos.length, g.slug).toBeGreaterThanOrEqual(1);
      expect(g.generos.length, g.slug).toBeLessThanOrEqual(2);
      for (const x of g.generos) expect(generos.has(x), `${g.slug}: ${x}`).toBe(true);
      expect(g.plataformas.length).toBeGreaterThanOrEqual(1);
      expect(g.plataformas.length).toBeLessThanOrEqual(4);
      for (const x of g.plataformas) expect(plataformas.has(x), `${g.slug}: ${x}`).toBe(true);
      expect(["L", "10", "12", "14", "16", "18"]).toContain(g.classificacao);
      expect(g.descricao.length).toBeGreaterThan(40);
      expect(Number.isNaN(Date.parse(g.lancamento))).toBe(false);
    }
  });

  it("preços na faixa, 3+ a exatamente R$ 100 e 5+ a R$ 100 ou mais", () => {
    for (const g of GAMES) {
      expect(g.precoCentavos).toBeGreaterThanOrEqual(1990);
      expect(g.precoCentavos).toBeLessThanOrEqual(29990);
      expect(g.aluguelCentavos.d3).toBeLessThan(g.aluguelCentavos.d7);
      expect(g.aluguelCentavos.d7).toBeLessThan(g.aluguelCentavos.d14);
    }
    expect(GAMES.filter((g) => g.precoCentavos === 10000).length).toBeGreaterThanOrEqual(3);
    expect(GAMES.filter((g) => g.precoCentavos >= 10000).length).toBeGreaterThanOrEqual(5);
  });

  it("8 promoções de 1 a 7 dias, mais baratas, e 5 destaques", () => {
    const promos = GAMES.filter((g) => g.promo);
    expect(promos).toHaveLength(8);
    for (const g of promos) {
      expect(g.promo!.dias).toBeGreaterThanOrEqual(1);
      expect(g.promo!.dias).toBeLessThanOrEqual(7);
      expect(g.promo!.precoCentavos).toBeLessThan(g.precoCentavos);
    }
    expect(GAMES.filter((g) => g.destaque)).toHaveLength(5);
  });

  it("3 a 8 avaliações fixas por jogo, notas 1..5", () => {
    for (const g of GAMES) {
      const n = FIXED_REVIEWS.filter((r) => r.gameId === g.id).length;
      expect(n, g.slug).toBeGreaterThanOrEqual(3);
      expect(n, g.slug).toBeLessThanOrEqual(8);
    }
    for (const r of FIXED_REVIEWS) {
      expect([1, 2, 3, 4, 5]).toContain(r.nota);
      expect(r.comentario.length).toBeGreaterThan(0);
      expect(r.comentario.length).toBeLessThanOrEqual(500);
    }
  });

  it("2+ jogos com média 4,5 e pelo menos um empate de nota", () => {
    const medias = GAMES.map((g) => media(g.id));
    expect(medias.filter((m) => m === 4.5).length).toBeGreaterThanOrEqual(2);
    expect(new Set(medias).size).toBeLessThan(medias.length);
  });

  it("slugs usados pelos bugs existem", () => {
    const slugs = GAMES.map((g) => g.slug);
    expect(slugs).toContain("estrela-de-ferro");
    expect(slugs).toContain("vale-dos-ecos");
  });

  it("nenhum nome lembra marca real", () => {
    const marcas =
      /mario|zelda|halo|fifa|minecraft|pok[eé]mon|sonic|doom|fortnite|tetris|pac-?man|witcher|skyrim/i;
    for (const g of GAMES) expect(g.nome, g.slug).not.toMatch(marcas);
  });
});
