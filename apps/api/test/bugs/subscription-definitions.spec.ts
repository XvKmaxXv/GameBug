import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { SUBSCRIPTION_BUGS } from "../../src/bugs/definitions/subscription";
import { PACKS } from "../../src/bugs/packs";

const FRONTEND = {
  SUB_TESTE_REPETIDO: "0142ee5596f7fe9b",
  SUB_SELO_PLANO_TROCADO: "335f532dbea07fe9",
  SUB_DIALOGO_SEM_FOCO: "c58f3173def4a423",
  SUB_ASSINAR_LENTO: "5730e2d02a1753a7",
};

describe("bugs da assinatura", () => {
  it("12 bugs da assinatura, todos sessao, com sintoma único", () => {
    expect(SUBSCRIPTION_BUGS).toHaveLength(12);
    for (const b of SUBSCRIPTION_BUGS) {
      expect(b.area).toBe("subscription");
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^(Assinatura|Biblioteca|Aluguel): /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(new Set(SUBSCRIPTION_BUGS.map((b) => b.symptom)).size).toBe(12);
    expect(new Set(SUBSCRIPTION_BUGS.map((b) => b.code)).size).toBe(12);
  });

  it("tipos da tabela do spec", () => {
    const tipo = Object.fromEntries(SUBSCRIPTION_BUGS.map((b) => [b.code, b.type]));
    expect(tipo).toEqual({
      SUB_UPGRADE_SEM_PROPORCIONAL: "calculo",
      SUB_DOWNGRADE_IMEDIATO: "funcional",
      SUB_TESTE_REPETIDO: "validacao",
      SUB_CANCELA_CORTA_ACESSO: "funcional",
      SUB_ANCORA_DERIVA: "data",
      SUB_TESTE_COBRA_CEDO: "data",
      SUB_RECUSA_MANTEM_ACESSO: "funcional",
      SUB_ALUGA_JOGO_DO_PLANO: "funcional",
      SUB_SELO_PLANO_TROCADO: "visual",
      SUB_DIALOGO_SEM_FOCO: "acessibilidade",
      SUB_ASSINAR_LENTO: "desempenho",
      SUB_VALOR_EM_CENTAVOS: "api",
    });
  });

  it("os 4 de frontend têm os presentationId do plano, distintos de todos os outros", () => {
    const front = SUBSCRIPTION_BUGS.filter((b) => b.frontend);
    expect(Object.fromEntries(front.map((b) => [b.code, b.presentationId]))).toEqual(FRONTEND);
    for (const b of SUBSCRIPTION_BUGS.filter((x) => !x.frontend)) expect(b.presentationId).toBeUndefined();
    const todos = CATALOG.all()
      .filter((b) => b.presentationId)
      .map((b) => b.presentationId);
    expect(new Set(todos).size).toBe(todos.length);
  });

  it("pacote subscription = os 12", () => {
    expect([...PACKS.subscription].sort()).toEqual(SUBSCRIPTION_BUGS.map((b) => b.code).sort());
  });

  it("o catálogo sorteável tem 62", () => expect(CATALOG.drawableCodes()).toHaveLength(62));
});
