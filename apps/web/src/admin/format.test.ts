import { describe, expect, test } from "vitest";
import { formatOffset, formatRealBr, formatRelativo } from "./format";

describe("formatRealBr", () => {
  test("data e hora em Brasília", () => {
    expect(formatRealBr("2026-01-10T12:00:00.000Z")).toBe("10/01/2026 09:00:00");
  });

  test("perto da meia-noite cai no dia anterior em Brasília", () => {
    expect(formatRealBr("2026-03-10T02:30:05.000Z")).toBe("09/03/2026 23:30:05");
  });
});

describe("formatOffset", () => {
  test.each([
    [0, "relógio da sessão: sem deslocamento"],
    [266400, "relógio da sessão: +3 dias 2 h"],
    [86400, "relógio da sessão: +1 dia"],
    [90, "relógio da sessão: +1 min"],
    [3600 + 120, "relógio da sessão: +1 h 2 min"],
  ])("%i s → %s", (segundos, texto) => {
    expect(formatOffset(segundos)).toBe(texto);
  });
});

describe("formatRelativo", () => {
  test.each([
    [90, "+1 min 30 s"],
    [190, "+3 min 10 s"],
    [60, "+1 min"],
    [0, "+0 s"],
    [3725, "+1 h 2 min 5 s"],
  ])("%i s → %s", (segundos, texto) => {
    expect(formatRelativo(segundos)).toBe(texto);
  });
});
