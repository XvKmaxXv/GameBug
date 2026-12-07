import { vi } from "vitest";

/**
 * Congela o `Date` ao meio-dia (12:00) de Brasília do dia atual. O aluguel inicial do `rental_bug_user`
 * vence às 21:00 (os bugs de vencimento se somam), então testes que dependem dele não podem usar o relógio
 * real depois das 21:00. Chame `vi.useRealTimers()` no `afterAll`.
 */
export function fixarMeioDia(): Date {
  const brasilia = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
  const meioDia = new Date(`${brasilia}T12:00:00-03:00`);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(meioDia);
  return meioDia;
}
