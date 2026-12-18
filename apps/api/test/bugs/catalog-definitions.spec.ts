import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { CATALOG_BUGS, CHAOS_SEEDS } from "../../src/bugs/definitions/catalog";
import { draw } from "../../src/bugs/engine";
import { PACKS } from "../../src/bugs/packs";

const CODIGOS = [
  "CAT_AVALIACAO_DUPLICADA",
  "CAT_AVALIACOES_LENTAS",
  "CAT_BUSCA_LENTA",
  "CAT_CAPA_TROCADA",
  "CAT_ESTRELAS_ARREDONDADAS",
  "CAT_FILTRO_PRECO_EXCLUSIVO",
  "CAT_LISTA_FALHA_INTERMITENTE",
  "CAT_ORDEM_NOTA_DESEMPATE",
  "CAT_PRECO_CORTADO",
  "CAT_TOTAL_ERRADO",
];

describe("bugs do catálogo", () => {
  it("10 bugs do catálogo com sintomas únicos e escopo sessão", () => {
    expect(CATALOG_BUGS.map((b) => b.code).sort()).toEqual(CODIGOS);
    for (const b of CATALOG_BUGS) {
      expect(b.area).toBe("catalogo");
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^Catálogo: /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(new Set(CATALOG_BUGS.map((b) => b.symptom)).size).toBe(10);
  });

  it("tipos da tabela do spec", () => {
    const tipo = Object.fromEntries(CATALOG_BUGS.map((b) => [b.code, b.type]));
    expect(tipo).toEqual({
      CAT_CAPA_TROCADA: "visual",
      CAT_PRECO_CORTADO: "visual",
      CAT_ESTRELAS_ARREDONDADAS: "visual",
      CAT_BUSCA_LENTA: "desempenho",
      CAT_AVALIACOES_LENTAS: "desempenho",
      CAT_LISTA_FALHA_INTERMITENTE: "intermitente",
      CAT_AVALIACAO_DUPLICADA: "intermitente",
      CAT_FILTRO_PRECO_EXCLUSIVO: "calculo",
      CAT_ORDEM_NOTA_DESEMPATE: "funcional",
      CAT_TOTAL_ERRADO: "api",
    });
  });

  it("presentationIds dos 3 de frontend", () => {
    const front = Object.fromEntries(
      CATALOG_BUGS.filter((b) => b.frontend).map((b) => [b.code, b.presentationId]),
    );
    expect(front).toEqual({
      CAT_CAPA_TROCADA: "a83f20c6d1b94e57",
      CAT_PRECO_CORTADO: "3d9e71b0c5a2f846",
      CAT_ESTRELAS_ARREDONDADAS: "e6047bd29c13a5f8",
    });
  });

  it("pacotes visual, slow e flaky", () => {
    expect([...PACKS.visual].sort()).toEqual([
      "CAT_CAPA_TROCADA",
      "CAT_ESTRELAS_ARREDONDADAS",
      "CAT_PRECO_CORTADO",
    ]);
    expect([...PACKS.slow].sort()).toEqual(["CAT_AVALIACOES_LENTAS", "CAT_BUSCA_LENTA"]);
    expect([...PACKS.flaky].sort()).toEqual(["CAT_AVALIACAO_DUPLICADA", "CAT_LISTA_FALHA_INTERMITENTE"]);
  });

  // A contagem do catálogo sorteável fica só aqui (antes repetida em cada spec de área).
  it("drawableCodes tem 74: todos os bugs de escopo sessão", () => {
    const sessao = CATALOG.all()
      .filter((b) => b.scope === "sessao")
      .map((b) => b.code)
      .sort();
    expect([...CATALOG.drawableCodes()].sort()).toEqual(sessao);
    expect(sessao).toHaveLength(74);
  });

  it("cada CHAOS_SEEDS sorteia o seu bug com 5 bugs por login", () => {
    for (const [codigo, seed] of Object.entries(CHAOS_SEEDS)) {
      expect(draw(seed, CATALOG.drawableCodes(), 5), `${codigo} pela seed ${seed}`).toContain(codigo);
    }
    expect(Object.keys(CHAOS_SEEDS).sort()).toEqual([
      "CAT_FILTRO_PRECO_EXCLUSIVO",
      "CAT_ORDEM_NOTA_DESEMPATE",
      "CAT_TOTAL_ERRADO",
    ]);
  });

  it("as seeds citadas no README sorteiam o bug que dizem", () => {
    const readme = readFileSync(join(process.cwd(), "src/bugs/README.md"), "utf8");
    const citadas = new Map<string, Set<string>>();
    for (const linha of readme.split(/\r?\n/)) {
      const codigo = /^\|\s*`(CAT_[A-Z_]+)`/.exec(linha)?.[1];
      if (!codigo) continue;
      for (const m of linha.matchAll(/`(cat-\d{4})`/g)) {
        citadas.set(codigo, (citadas.get(codigo) ?? new Set()).add(m[1] as string));
      }
    }
    expect([...citadas.keys()].sort()).toEqual(Object.keys(CHAOS_SEEDS).sort());
    for (const [codigo, seeds] of citadas) {
      expect([...seeds], codigo).toEqual([CHAOS_SEEDS[codigo as keyof typeof CHAOS_SEEDS]]);
      for (const seed of seeds) {
        expect(draw(seed, CATALOG.drawableCodes(), 5), `${codigo} pela seed ${seed}`).toContain(codigo);
      }
    }
  });
});
