import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { RENTAL_BUGS } from "../../src/bugs/definitions/rental";
import { PACKS } from "../../src/bugs/packs";

const FRONTEND = [
  "RNT_CALENDARIO_SEM_TECLADO",
  "RNT_DATA_FORMATO_US",
  "RNT_INICIO_PASSADO",
  "RNT_LISTA_LENTA",
  "RNT_TOTAL_NAO_ATUALIZA",
];

describe("bugs do aluguel", () => {
  it("12 bugs do aluguel, todos sessao, com sintoma único", () => {
    expect(RENTAL_BUGS).toHaveLength(12);
    for (const b of RENTAL_BUGS) {
      expect(b.area).toBe("rental");
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^(Aluguel|Biblioteca): /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(new Set(RENTAL_BUGS.map((b) => b.symptom)).size).toBe(12);
    expect(new Set(RENTAL_BUGS.map((b) => b.code)).size).toBe(12);
  });

  it("tipos da tabela do spec", () => {
    const tipo = Object.fromEntries(RENTAL_BUGS.map((b) => [b.code, b.type]));
    expect(tipo).toEqual({
      RNT_VENCE_DIA_ANTES: "data",
      RNT_VIRADA_UTC: "data",
      RNT_RENOVA_DE_HOJE: "funcional",
      RNT_EXPIRADO_JOGA: "funcional",
      RNT_INICIO_PASSADO: "validacao",
      RNT_PRECO_PERIODO: "calculo",
      RNT_CUPOM_NO_ALUGUEL: "calculo",
      RNT_DATA_FORMATO_US: "visual",
      RNT_TOTAL_NAO_ATUALIZA: "funcional",
      RNT_CALENDARIO_SEM_TECLADO: "acessibilidade",
      RNT_LISTA_LENTA: "desempenho",
      RNT_DIAS_RESTANTES_NEGATIVO: "api",
    });
  });

  it("os 5 de frontend têm presentationId distinto de todos os outros", () => {
    const front = RENTAL_BUGS.filter((b) => b.frontend);
    expect(front.map((b) => b.code).sort()).toEqual(FRONTEND);
    for (const b of RENTAL_BUGS.filter((x) => !x.frontend)) expect(b.presentationId).toBeUndefined();
    const todos = CATALOG.all()
      .filter((b) => b.presentationId)
      .map((b) => b.presentationId);
    expect(new Set(todos).size).toBe(todos.length);
    for (const b of front) expect(b.presentationId).toMatch(/^[0-9a-f]{16}$/);
  });

  it("pacote rental = os 12", () => {
    expect([...PACKS.rental].sort()).toEqual(RENTAL_BUGS.map((b) => b.code).sort());
  });

  it("o catálogo sorteável tem 50", () => expect(CATALOG.drawableCodes()).toHaveLength(50));
});
