import { describe, expect, it } from "vitest";
import { advance, authNow, InvalidClockAdvanceError, MAX_OFFSET_SECONDS, now } from "../../src/clock/clock";

const real = new Date("2026-01-10T12:00:00Z");

describe("relógio da sessão", () => {
  it("sem deslocamento é a hora real", () => expect(now({ clockOffsetSeconds: 0 }, real)).toEqual(real));

  it("authNow soma o deslocamento do login, não o do produto", () => {
    const s = { clockOffsetSeconds: 86400, authClockOffsetSeconds: 1860 };
    expect(authNow(s, real).toISOString()).toBe("2026-01-10T12:31:00.000Z");
    expect(now(s, real).toISOString()).toBe("2026-01-11T12:00:00.000Z");
  });

  it("avanços acumulam", () => {
    let s = { clockOffsetSeconds: 0 };
    s = { clockOffsetSeconds: advance(s, { days: 8 }) };
    s = { clockOffsetSeconds: advance(s, { hours: 2 }) };
    expect(now(s, real).toISOString()).toBe("2026-01-18T14:00:00.000Z");
  });

  it("minutos e combinação", () =>
    expect(advance({ clockOffsetSeconds: 0 }, { days: 1, hours: 1, minutes: 1 })).toBe(86400 + 3600 + 60));

  it.each([
    { days: -1 },
    {},
    { days: 0 },
    { days: 3651 },
    { days: 1.5 },
    { hours: -1, days: 2 },
    { minutes: NaN },
  ])("avanço inválido %o", (d) =>
    expect(() => advance({ clockOffsetSeconds: 0 }, d)).toThrow(InvalidClockAdvanceError),
  );

  it("estouro acumulado é recusado", () =>
    expect(() => advance({ clockOffsetSeconds: 3000 * 86400 }, { days: 700 })).toThrow(
      InvalidClockAdvanceError,
    ));

  it("exatamente 3650 dias no total é aceito", () =>
    expect(advance({ clockOffsetSeconds: 0 }, { days: 3650 })).toBe(MAX_OFFSET_SECONDS));

  it("now não altera o estado", () => {
    const s = { clockOffsetSeconds: 60 };
    now(s, real);
    expect(s.clockOffsetSeconds).toBe(60);
  });
});
