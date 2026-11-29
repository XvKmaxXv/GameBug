import { describe, expect, it } from "vitest";
import { BugCatalog, CATALOG, type BugDefinition } from "../../src/bugs/catalog";
import { PACKS, validatePacks } from "../../src/bugs/packs";

const bug = (over: Partial<BugDefinition> = {}): BugDefinition => ({
  code: "BUG_A",
  area: "carrinho",
  type: "calculo",
  severity: "alta",
  description: "Soma errada",
  symptom: "Carrinho: valor total incorreto",
  frontend: false,
  ...over,
});

describe("BugCatalog", () => {
  it("registra e devolve por código", () => {
    const c = new BugCatalog();
    c.register(bug());
    expect(c.get("BUG_A")?.symptom).toBe("Carrinho: valor total incorreto");
    expect(c.get("BUG_X")).toBeUndefined();
  });
  it("all() e codes() ordenados por código", () => {
    const c = new BugCatalog();
    c.register(bug({ code: "BUG_B", symptom: "s1" }));
    c.register(bug({ code: "BUG_A", symptom: "s2" }));
    expect(c.codes()).toEqual(["BUG_A", "BUG_B"]);
    expect(c.all().map((b) => b.code)).toEqual(["BUG_A", "BUG_B"]);
  });
  it("catálogo rejeita código duplicado", () => {
    const c = new BugCatalog();
    c.register(bug());
    expect(() => c.register(bug({ symptom: "outro" }))).toThrow(/BUG_A/);
  });
  it("catálogo rejeita sintoma duplicado", () => {
    const c = new BugCatalog();
    c.register(bug());
    expect(() => c.register(bug({ code: "BUG_B" }))).toThrow(/sintoma/i);
  });
  it.each(["bug-a", "Bug_A", "BUG A", "", "_BUG", "BUG_"])(
    "catálogo rejeita código fora do padrão %j",
    (code) => expect(() => new BugCatalog().register(bug({ code }))).toThrow(/código/i),
  );
  it("CATALOG está vazio nesta etapa", () => expect(CATALOG.codes()).toEqual([]));
});

describe("packs", () => {
  it("pacote com código inexistente falha", () => {
    const c = new BugCatalog();
    c.register(bug());
    expect(() => validatePacks(c, { ...PACKS, checkout: ["BUG_A", "BUG_NAO_EXISTE"] })).toThrow(
      /BUG_NAO_EXISTE/,
    );
  });
  it("pacotes com códigos existentes passam", () => {
    const c = new BugCatalog();
    c.register(bug());
    expect(() => validatePacks(c, { ...PACKS, checkout: ["BUG_A"] })).not.toThrow();
  });
  it("PACKS atuais são válidos contra o CATALOG", () => expect(() => validatePacks(CATALOG)).not.toThrow());
  it("PACKS tem os seis pacotes", () =>
    expect(Object.keys(PACKS).sort()).toEqual([
      "checkout",
      "flaky",
      "rental",
      "slow",
      "subscription",
      "visual",
    ]));
});
