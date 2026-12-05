import {
  addCartItemSchema,
  addDays,
  brasiliaDay,
  brasiliaMidnight,
  daysLeft,
  diffDays,
  formatDayBr,
  parseDay,
  rentalCoverage,
  rentalStatus,
} from "@gamebug/shared";
import { describe, expect, it } from "vitest";

describe("brasiliaDay", () => {
  it("usa o dia de Brasília (UTC-3)", () => {
    expect(brasiliaDay(new Date("2027-01-01T01:30:00Z"))).toBe("2026-12-31");
    expect(brasiliaDay(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01");
  });
});

describe("contas de dia", () => {
  it("addDays, diffDays, midnight e formato", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(diffDays("2027-01-02", "2026-12-30")).toBe(3);
    expect(brasiliaMidnight("2026-12-05").toISOString()).toBe("2026-12-05T03:00:00.000Z");
    expect(formatDayBr("2026-12-05")).toBe("05/12/2026");
  });
});

describe("rentalCoverage", () => {
  it("cobre de D a D + N - 1 e vence à meia-noite de D + N", () => {
    const a = rentalCoverage("2026-12-05", 3);
    expect(a.ultimoDia).toBe("2026-12-07");
    expect(a.venceEm.toISOString()).toBe("2026-12-08T03:00:00.000Z");
    const b = rentalCoverage("2026-12-30", 3);
    expect(b.ultimoDia).toBe("2027-01-01");
    expect(b.venceEm.toISOString()).toBe("2027-01-02T03:00:00.000Z");
  });
});

describe("rentalStatus", () => {
  const comecaEm = new Date("2026-12-05T03:00:00Z");
  const venceEm = new Date("2026-12-08T03:00:00Z");
  const base = { comecaEm, venceEm, encerradoEm: null };
  it("respeita as fronteiras", () => {
    expect(rentalStatus(base, new Date(venceEm.getTime() - 1))).toBe("ativo");
    expect(rentalStatus(base, venceEm)).toBe("expirado");
    expect(rentalStatus(base, new Date(comecaEm.getTime() - 1))).toBe("agendado");
    expect(rentalStatus(base, comecaEm)).toBe("ativo");
    expect(rentalStatus({ ...base, encerradoEm: comecaEm }, comecaEm)).toBe("encerrado");
  });
});

describe("daysLeft", () => {
  const venceEm = new Date("2026-12-08T03:00:00Z");
  it("conta 1 no último dia e negativo depois", () => {
    expect(daysLeft(venceEm, new Date("2026-12-07T15:00:00Z"))).toBe(1);
    expect(daysLeft(venceEm, new Date("2026-12-10T15:00:00Z"))).toBe(-2);
  });
});

describe("parseDay", () => {
  it("só aceita data real AAAA-MM-DD", () => {
    expect(parseDay("2026-12-05")).toBe("2026-12-05");
    expect(parseDay("2026-02-30")).toBeNull();
    expect(parseDay("05/12/2026")).toBeNull();
  });
});

describe("addCartItemSchema", () => {
  const erro = (v: unknown) => {
    const r = addCartItemSchema.safeParse(v);
    return r.success ? null : r.error.issues.map((i) => [i.path.join("."), i.message]);
  };
  it("valida dias e inicio", () => {
    expect(erro({ jogo_id: 1, tipo: "aluguel", dias: 5, inicio: "2026-12-05" })).toContainEqual([
      "dias",
      "Escolha 3, 7 ou 14 dias.",
    ]);
    expect(erro({ jogo_id: 1, tipo: "aluguel", dias: 3, inicio: "2026-13-01" })).toContainEqual([
      "inicio",
      "Data inválida.",
    ]);
  });
  it("compra continua válida e aluguel correto passa", () => {
    expect(erro({ jogo_id: 1 })).toBeNull();
    expect(erro({ jogo_id: 1, tipo: "aluguel", dias: 7, inicio: "2026-12-05" })).toBeNull();
  });
});
