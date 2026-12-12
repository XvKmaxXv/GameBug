import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { CHECKOUT_BUGS } from "../../src/bugs/definitions/checkout";
import { PACKS } from "../../src/bugs/packs";

const FRONTEND = [
  "CHK_CONTADOR_DESATUALIZADO",
  "CHK_CUPOM_LENTO",
  "CHK_ERROS_SEM_ANUNCIO",
  "CHK_PAGAMENTO_DUPLICADO",
  "CHK_VALIDADE_PASSADA",
];

describe("bugs da compra", () => {
  it("12 bugs da compra, todos sessao, com sintoma único", () => {
    expect(CHECKOUT_BUGS).toHaveLength(12);
    for (const b of CHECKOUT_BUGS) {
      expect(b.area).toBe("checkout");
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^(Carrinho|Checkout|Pedidos): /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(new Set(CHECKOUT_BUGS.map((b) => b.symptom)).size).toBe(12);
    expect(new Set(CHECKOUT_BUGS.map((b) => b.code)).size).toBe(12);
  });

  it("tipos da tabela do spec", () => {
    const tipo = Object.fromEntries(CHECKOUT_BUGS.map((b) => [b.code, b.type]));
    expect(tipo).toEqual({
      CHK_CUPOM_ACUMULA_PROMO: "calculo",
      CHK_TOTAL_CENTAVO: "calculo",
      CHK_ACEITA_JOGO_COMPRADO: "funcional",
      CHK_UMAVEZ_REUTILIZAVEL: "funcional",
      CHK_VALIDADE_PASSADA: "validacao",
      CHK_CUPOM_CAIXA_ESPACO: "validacao",
      CHK_CONTADOR_DESATUALIZADO: "visual",
      CHK_CUPOM_LENTO: "desempenho",
      CHK_PAGAMENTO_DUPLICADO: "intermitente",
      CHK_ERROS_SEM_ANUNCIO: "acessibilidade",
      CHK_STATUS_201_VIRA_200: "api",
      CHK_PEDIDO_SEM_DESCONTO: "api",
    });
  });

  it("os 5 de frontend têm presentationId distinto de todos os outros", () => {
    const front = CHECKOUT_BUGS.filter((b) => b.frontend);
    expect(front.map((b) => b.code).sort()).toEqual(FRONTEND);
    for (const b of CHECKOUT_BUGS.filter((x) => !x.frontend)) expect(b.presentationId).toBeUndefined();
    const todos = CATALOG.all()
      .filter((b) => b.presentationId)
      .map((b) => b.presentationId);
    expect(new Set(todos).size).toBe(todos.length);
    for (const b of front) expect(b.presentationId).toMatch(/^[0-9a-f]{16}$/);
  });

  it("pacote checkout = os 12", () => {
    expect([...PACKS.checkout].sort()).toEqual(CHECKOUT_BUGS.map((b) => b.code).sort());
  });

  it("o catálogo sorteável tem 74", () => expect(CATALOG.drawableCodes()).toHaveLength(74));
});
