import { ADMIN_BUG_AREAS, ADMIN_BUG_SEVERIDADES, ADMIN_BUG_TIPOS, adminBugSchema } from "@gamebug/shared";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";

const distintos = (valores: string[]) => [...new Set(valores)].sort();

describe("enums de área, tipo e severidade do admin", () => {
  it("cobrem o que o catálogo usa", () => {
    const bugs = CATALOG.all();
    expect(distintos(bugs.map((b) => b.area))).toEqual([...ADMIN_BUG_AREAS].sort());
    // "resiliencia" é um BugType válido que nenhum bug usa ainda: o enum o aceita, o catálogo é um subconjunto.
    expect(ADMIN_BUG_TIPOS).toEqual(expect.arrayContaining(distintos(bugs.map((b) => b.type))));
    expect(distintos(bugs.map((b) => b.severity))).toEqual([...ADMIN_BUG_SEVERIDADES].sort());
  });

  it("o schema recusa um valor fora do enum", () => {
    const bug = {
      codigo: "X",
      area: "checkout",
      tipo: "funcional",
      severidade: "media",
      descricao: "d",
      sintoma: "s",
      frontend: false,
      escopo: "sessao",
      pacotes: [],
    };
    expect(adminBugSchema.safeParse(bug).success).toBe(true);
    expect(adminBugSchema.safeParse({ ...bug, severidade: "gravissima" }).success).toBe(false);
  });
});
