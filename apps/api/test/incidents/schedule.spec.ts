import { INCIDENT_TYPES } from "@gamebug/shared";
import { describe, expect, it } from "vitest";
import { surpriseSchedule } from "../../src/incidents/schedule";

const LOGIN = new Date("2026-01-10T12:00:00.000Z");
const seg = (d: Date) => (d.getTime() - LOGIN.getTime()) / 1000;

describe("surpriseSchedule", () => {
  it("mesma seed e mesmo login dão o mesmo resultado", () => {
    expect(surpriseSchedule("abc", "unstable", LOGIN)).toEqual(surpriseSchedule("abc", "unstable", LOGIN));
  });

  it("seeds diferentes dão resultados diferentes", () => {
    expect(surpriseSchedule("abc", "unstable", LOGIN)).not.toEqual(
      surpriseSchedule("abd", "unstable", LOGIN),
    );
  });

  it("unstable: primeira entre 60 e 120 s, intervalos de 120 a 240 s, durações de 10 a 30 s", () => {
    for (let n = 0; n < 50; n++) {
      const a = surpriseSchedule(`u-${n}`, "unstable", LOGIN);
      expect(a.length).toBeGreaterThan(5);
      const primeiro = a[0]!;
      const instante = primeiro.avisoEm ?? primeiro.inicio;
      expect(seg(instante)).toBeGreaterThanOrEqual(60);
      expect(seg(instante)).toBeLessThanOrEqual(120);
      a.forEach((x, i) => {
        const dur = (x.fim.getTime() - x.inicio.getTime()) / 1000;
        expect(dur).toBeGreaterThanOrEqual(10);
        expect(dur).toBeLessThanOrEqual(30);
        if (i > 0) {
          const gap = ((x.avisoEm ?? x.inicio).getTime() - a[i - 1]!.fim.getTime()) / 1000;
          expect(gap).toBeGreaterThanOrEqual(120);
          expect(gap).toBeLessThanOrEqual(240);
        }
      });
    }
  });

  it("chaos: primeira entre 180 e 300 s, intervalos de 300 a 480 s", () => {
    for (let n = 0; n < 50; n++) {
      const a = surpriseSchedule(`c-${n}`, "chaos", LOGIN);
      const instante = a[0]!.avisoEm ?? a[0]!.inicio;
      expect(seg(instante)).toBeGreaterThanOrEqual(180);
      expect(seg(instante)).toBeLessThanOrEqual(300);
      a.slice(1).forEach((x, i) => {
        const gap = ((x.avisoEm ?? x.inicio).getTime() - a[i]!.fim.getTime()) / 1000;
        expect(gap).toBeGreaterThanOrEqual(300);
        expect(gap).toBeLessThanOrEqual(480);
      });
    }
  });

  it("manutenção avisa 15 s antes; os outros tipos não têm aviso", () => {
    const todos = Array.from({ length: 100 }, (_, n) => surpriseSchedule(`m-${n}`, "unstable", LOGIN)).flat();
    const manut = todos.filter((x) => x.tipo === "manutencao");
    expect(manut.length).toBeGreaterThan(0);
    for (const x of manut) expect(x.inicio.getTime() - x.avisoEm!.getTime()).toBe(15_000);
    for (const x of todos.filter((y) => y.tipo !== "manutencao")) expect(x.avisoEm).toBeNull();
  });

  it("lentidão tem atraso de 2000 a 5000 ms; os outros tipos não", () => {
    const todos = Array.from({ length: 100 }, (_, n) => surpriseSchedule(`l-${n}`, "unstable", LOGIN)).flat();
    const lentas = todos.filter((x) => x.tipo === "lentidao");
    expect(lentas.length).toBeGreaterThan(0);
    for (const x of lentas) {
      expect(x.atrasoMs).toBeGreaterThanOrEqual(2000);
      expect(x.atrasoMs).toBeLessThanOrEqual(5000);
    }
    for (const x of todos.filter((y) => y.tipo !== "lentidao")) expect(x.atrasoMs).toBeNull();
  });

  it("nada começa depois de 2 h", () => {
    for (let n = 0; n < 50; n++) {
      for (const x of surpriseSchedule(`h-${n}`, "unstable", LOGIN))
        expect(seg(x.inicio)).toBeLessThanOrEqual(7200);
    }
  });

  it("200 seeds cobrem os 5 tipos", () => {
    const tipos = new Set(
      Array.from({ length: 200 }, (_, n) => surpriseSchedule(`t-${n}`, "unstable", LOGIN)).flatMap((a) =>
        a.map((x) => x.tipo),
      ),
    );
    expect([...tipos].sort()).toEqual([...INCIDENT_TYPES].sort());
  });
});
