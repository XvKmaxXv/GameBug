import { afterEach, describe, expect, it, vi } from "vitest";
import { fixarMeioDia } from "./meio-dia";

afterEach(() => vi.useRealTimers());

const meioDia = (agora: string) => fixarMeioDia(new Date(agora)).toISOString();

describe("fixarMeioDia", () => {
  it("depois do meio-dia em Brasília → o meio-dia de hoje", () => {
    expect(meioDia("2026-12-13T18:00:00Z")).toBe("2026-12-13T15:00:00.000Z");
  });

  it("antes do meio-dia em Brasília → o de ontem", () => {
    expect(meioDia("2026-12-13T10:00:00Z")).toBe("2026-12-12T15:00:00.000Z");
  });

  it("exatamente ao meio-dia → o próprio instante", () => {
    expect(meioDia("2026-12-13T15:00:00Z")).toBe("2026-12-13T15:00:00.000Z");
  });

  it("depois das 21:00 de Brasília (já é outro dia em UTC) → o meio-dia do mesmo dia de Brasília", () => {
    expect(meioDia("2026-12-14T00:30:00Z")).toBe("2026-12-13T15:00:00.000Z");
  });

  it("nunca fica à frente do instante dado", () => {
    for (const h of [0, 3, 14, 15, 16, 23]) {
      const agora = new Date(Date.UTC(2026, 11, 13, h, 59));
      expect(fixarMeioDia(agora).getTime()).toBeLessThanOrEqual(agora.getTime());
    }
  });

  it("congela o Date no instante devolvido", () => {
    const m = fixarMeioDia(new Date("2026-12-13T18:00:00Z"));
    expect(new Date().getTime()).toBe(m.getTime());
  });
});
