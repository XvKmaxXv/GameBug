import {
  checkoutRequestSchema,
  installmentOptions,
  isExpiryValid,
  isValidCardNumber,
  isValidCpf,
  parseExpiry,
} from "@gamebug/shared";
import { describe, expect, it } from "vitest";

describe("isValidCpf", () => {
  it("aceita com e sem máscara", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
  });
  it("rejeita repetidos, dígito errado e tamanho errado", () => {
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("5299822472")).toBe(false);
  });
});

describe("isValidCardNumber", () => {
  it("aceita Luhn com 16 dígitos, ignorando espaços", () => {
    expect(isValidCardNumber("4111 1111 1111 1111")).toBe(true);
    for (const n of ["4111111111111111", "4000000000000002", "4000000000009995"]) {
      expect(isValidCardNumber(n)).toBe(true);
    }
  });
  it("rejeita Luhn inválido e 15 dígitos", () => {
    expect(isValidCardNumber("4111111111111112")).toBe(false);
    expect(isValidCardNumber("411111111111111")).toBe(false);
  });
});

describe("parseExpiry / isExpiryValid", () => {
  it("lê MM/AA", () => {
    expect(parseExpiry("12/30")).toEqual({ mes: 12, ano: 2030 });
    for (const v of ["13/30", "00/30", "1/30", "12/2030"]) expect(parseExpiry(v)).toBeNull();
  });
  it("vale até o fim do mês, em Brasília", () => {
    const agora = new Date("2026-11-30T23:59:00Z");
    expect(isExpiryValid({ mes: 11, ano: 2026 }, agora)).toBe(true);
    expect(isExpiryValid({ mes: 10, ano: 2026 }, agora)).toBe(false);
    expect(isExpiryValid({ mes: 12, ano: 2026 }, new Date("2026-12-31T23:59:59Z"))).toBe(true);
    expect(isExpiryValid({ mes: 12, ano: 2026 }, new Date("2027-01-01T00:00:00Z"))).toBe(true);
    expect(isExpiryValid({ mes: 12, ano: 2026 }, new Date("2027-01-01T02:59:59Z"))).toBe(true);
    expect(isExpiryValid({ mes: 12, ano: 2026 }, new Date("2027-01-01T03:00:00Z"))).toBe(false);
    // 31/01 22:30 em Brasília já é 01/02 em UTC: o cartão 01/26 ainda vale.
    expect(isExpiryValid({ mes: 1, ano: 2026 }, new Date("2026-02-01T01:30:00Z"))).toBe(true);
    expect(isExpiryValid({ mes: 1, ano: 2026 }, new Date("2026-02-01T03:00:00Z"))).toBe(false);
  });
});

describe("installmentOptions", () => {
  it("limita pela parcela mínima de 1000 centavos", () => {
    expect(installmentOptions(5000).map((o) => o.n)).toEqual([1, 2, 3, 4, 5]);
    expect(installmentOptions(900).map((o) => o.n)).toEqual([1]);
  });
  it("a primeira parcela absorve o resto", () => {
    const o = installmentOptions(10001).find((x) => x.n === 6);
    expect(o).toEqual({ n: 6, parcelaCentavos: 1666, primeiraCentavos: 1671 });
  });
});

describe("checkoutRequestSchema", () => {
  const base = {
    comprador: { nome: "Ana Souza", cpf: "529.982.247-25", email: "ana@example.com" },
    pagamento: {
      tipo: "cartao",
      numero: "4111 1111 1111 1111",
      nome: "ANA SOUZA",
      validade: "12/30",
      cvv: "123",
      parcelas: 1,
    },
    total_esperado: 59.9,
  };
  const campos = (v: unknown) => {
    const r = checkoutRequestSchema.safeParse(v);
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
  };
  it("aceita pedido válido e pix", () => {
    expect(campos(base)).toEqual([]);
    expect(campos({ ...base, pagamento: { tipo: "pix" } })).toEqual([]);
  });
  it("nome com uma palavra erra em comprador.nome", () => {
    expect(campos({ ...base, comprador: { ...base.comprador, nome: "Ana" } })).toContain("comprador.nome");
  });
  it("7 parcelas erra em pagamento.parcelas", () => {
    expect(campos({ ...base, pagamento: { ...base.pagamento, parcelas: 7 } })).toContain(
      "pagamento.parcelas",
    );
  });
  it("limites do nome do comprador (3 a 100, depois do trim)", () => {
    const nome = (n: string) => campos({ ...base, comprador: { ...base.comprador, nome: n } });
    expect(nome("Al")).toContain("comprador.nome");
    expect(nome(`A ${"b".repeat(99)}`)).toContain("comprador.nome");
    expect(nome(`A ${"b".repeat(98)}`)).toEqual([]);
  });
  it("limites do nome no cartão (3 a 50)", () => {
    const nome = (n: string) => campos({ ...base, pagamento: { ...base.pagamento, nome: n } });
    expect(nome("Al")).toContain("pagamento.nome");
    expect(nome("A".repeat(51))).toContain("pagamento.nome");
    expect(nome("A".repeat(50))).toEqual([]);
  });
  it("validade só no formato MM/AA, com mês de 01 a 12 (o vencimento fica no servidor)", () => {
    const erros = (validade: string) => {
      const r = checkoutRequestSchema.safeParse({ ...base, pagamento: { ...base.pagamento, validade } });
      return r.success ? [] : r.error.issues.filter((i) => i.path.join(".") === "pagamento.validade");
    };
    for (const v of ["01/30", "12/30", "01/00"]) expect(erros(v), v).toEqual([]);
    for (const v of ["13/30", "00/30", "1/30", "12/2030", "1230", "12-30", "", "ab/cd"]) {
      expect(
        erros(v).map((i) => i.message),
        v,
      ).toEqual(["Validade inválida. Use MM/AA."]);
    }
  });
  it("CVV com exatamente 3 dígitos", () => {
    const erros = (cvv: string) => {
      const r = checkoutRequestSchema.safeParse({ ...base, pagamento: { ...base.pagamento, cvv } });
      return r.success ? [] : r.error.issues.filter((i) => i.path.join(".") === "pagamento.cvv");
    };
    expect(erros("000")).toEqual([]);
    for (const v of ["12", "1234", "12a", " 123", ""]) {
      expect(
        erros(v).map((i) => i.message),
        v,
      ).toEqual(["CVV inválido. Use 3 dígitos."]);
    }
  });
});
