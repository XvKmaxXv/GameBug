import { describe, expect, it } from "vitest";
import {
  describeCharge,
  describeOrder,
  pageSlice,
  sortHistory,
  type HistoryRow,
} from "../../src/profile/history";

const linha = (n: number, valor: number | null, data: string): HistoryRow => ({
  data,
  tipo: valor === null ? "lista_desejos" : "pedido",
  numero: valor === null ? null : `GB-000${n}`,
  descricao: `x${n}`,
  valor,
  status: valor === null ? null : "pago",
  chave: [valor === null ? 2 : 0, n],
});

describe("describeOrder", () => {
  it("até 3 nomes; com mais, 'e mais N'", () => {
    expect(describeOrder(["A", "B", "C", "D", "E"])).toBe("A, B, C e mais 2");
    expect(describeOrder(["A", "B"])).toBe("A, B");
    expect(describeOrder(["A", "B", "C"])).toBe("A, B, C");
  });
});

describe("describeCharge", () => {
  it("tipo e plano", () => {
    expect(describeCharge("pendencia", "basico")).toBe("Pagamento da pendência — plano Básico");
    expect(describeCharge("assinatura", "premium")).toBe("Assinatura — plano Premium");
    expect(describeCharge("renovacao", "basico")).toBe("Renovação — plano Básico");
    expect(describeCharge("upgrade", "premium")).toBe("Upgrade — plano Premium");
  });
});

describe("sortHistory", () => {
  const rows = [
    linha(1, 10, "2026-01-01T00:00:00.000Z"),
    linha(2, null, "2026-01-05T00:00:00.000Z"),
    linha(3, 10, "2026-01-03T00:00:00.000Z"),
    linha(4, 5, "2026-01-02T00:00:00.000Z"),
  ];
  const nums = (r: HistoryRow[]) => r.map((x) => x.descricao);
  it("valor: sem valor por último nos dois sentidos; empate por data decrescente", () => {
    expect(nums(sortHistory(rows, "valor", "asc", false))).toEqual(["x4", "x3", "x1", "x2"]);
    expect(nums(sortHistory(rows, "valor", "desc", false))).toEqual(["x3", "x1", "x4", "x2"]);
  });
  it("data decrescente e crescente", () => {
    expect(nums(sortHistory(rows, "data", "desc", false))).toEqual(["x2", "x3", "x4", "x1"]);
    expect(nums(sortHistory(rows, "data", "asc", false))).toEqual(["x1", "x4", "x3", "x2"]);
  });
  it("valor como texto (bug): '100,00' vem antes de '31,80'", () => {
    const t = [linha(1, 100, "2026-01-01T00:00:00.000Z"), linha(2, 31.8, "2026-01-02T00:00:00.000Z")];
    expect(nums(sortHistory(t, "valor", "asc", true))).toEqual(["x1", "x2"]);
    expect(nums(sortHistory(t, "valor", "asc", false))).toEqual(["x2", "x1"]);
  });
  it("não muda a entrada", () => {
    const copia = [...rows];
    sortHistory(rows, "valor", "asc", false);
    expect(rows).toEqual(copia);
  });
});

describe("pageSlice", () => {
  const dez = Array.from({ length: 11 }, (_, i) => i);
  it("página certa e além da última", () => {
    expect(pageSlice(dez, 1, false)).toHaveLength(10);
    expect(pageSlice(dez, 2, false)).toEqual([10]);
    expect(pageSlice(dez, 3, false)).toEqual([]);
  });
  it("repete: a janela recua 1 da página 2 em diante", () => {
    expect(pageSlice(dez, 1, true)).toEqual(dez.slice(0, 10));
    expect(pageSlice(dez, 2, true)).toEqual([9]);
    expect(pageSlice(dez, 3, true)).toEqual([]);
    const vinte = Array.from({ length: 20 }, (_, i) => i);
    expect(pageSlice(vinte, 2, true)).toEqual(vinte.slice(9, 19));
  });
});
