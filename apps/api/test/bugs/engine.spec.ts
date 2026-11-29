import { SEED_REGEX, seedSchema } from "@gamebug/shared";
import { describe, expect, it } from "vitest";
import { draw, isActive, newSeed, roll } from "../../src/bugs/engine";

const codes = ["BUG_A", "BUG_B", "BUG_C", "BUG_D", "BUG_E", "BUG_F", "BUG_G", "BUG_H", "BUG_I", "BUG_J"];

describe("draw", () => {
  it("valor de referência do sorteio (golden)", () => {
    expect(draw("abc123", codes, 4)).toEqual(["BUG_A", "BUG_D", "BUG_E", "BUG_G"]);
    expect(draw("zzz", codes, 4)).toEqual(["BUG_A", "BUG_C", "BUG_D", "BUG_E"]);
  });
  it("independe da ordem de entrada", () =>
    expect(draw("abc123", [...codes].reverse(), 4)).toEqual(draw("abc123", codes, 4)));
  it("n maior que o catálogo devolve tudo", () => expect(draw("x", codes, 99)).toEqual(codes));
  it("catálogo vazio devolve vazio", () => expect(draw("x", [], 5)).toEqual([]));
  it("n = 0 devolve vazio", () => expect(draw("x", codes, 0)).toEqual([]));
});

describe("roll", () => {
  it("roll é determinístico (golden)", () =>
    expect(roll("abc123", "checkout", 0)).toBeCloseTo(0.22964022681117058, 12));
  it("fica em [0, 1)", () => {
    for (let i = 0; i < 50; i++) {
      const r = roll("s", "k", i);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
  });
});

describe("seed", () => {
  it.each(["", " ", "a b", "😀", "x".repeat(33), "ab;DROP"])("seed inválida %j", (s) =>
    expect(seedSchema.safeParse(s).success).toBe(false),
  );
  it.each(["a", "abc123", "A-b_C", "x".repeat(32)])("seed válida %j", (s) =>
    expect(seedSchema.safeParse(s).success).toBe(true),
  );
  it("newSeed gera seed válida", () => expect(SEED_REGEX.test(newSeed())).toBe(true));
  it("newSeed tem 8 caracteres hexadecimais", () => expect(newSeed()).toMatch(/^[0-9a-f]{8}$/));
});

describe("isActive", () => {
  const session = { activeBugs: ["BUG_A"] };
  it("ativo quando está na sessão e os bugs estão ligados", () =>
    expect(isActive(session, "BUG_A", { BUGS_ENABLED: true })).toBe(true));
  it("inativo quando não está na sessão", () =>
    expect(isActive(session, "BUG_B", { BUGS_ENABLED: true })).toBe(false));
  it("isActive respeita BUGS_ENABLED", () =>
    expect(isActive(session, "BUG_A", { BUGS_ENABLED: false })).toBe(false));
});
