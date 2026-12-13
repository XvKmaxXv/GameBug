import { vi } from "vitest";

/**
 * Congela o `Date` no último meio-dia (12:00) de Brasília que não está depois de `agora` (o meio-dia de hoje,
 * ou o de ontem antes das 12:00). O aluguel inicial do `rental_bug_user` vence às 21:00 (os bugs de vencimento
 * se somam), então testes que dependem dele não podem usar o relógio real depois das 21:00.
 *
 * O instante congelado nunca fica à frente do relógio real: o banco grava `started_at` com o `now()` real, e
 * um `Date` congelado horas à frente faz a sessão passar de `SESSION_MAX_HOURS` e ser revogada (401).
 * Chame `vi.useRealTimers()` no `afterAll`.
 */
export function fixarMeioDia(agora: Date = new Date()): Date {
  const brasilia = new Date(agora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  let meioDia = new Date(`${brasilia}T12:00:00-03:00`);
  if (meioDia.getTime() > agora.getTime()) meioDia = new Date(meioDia.getTime() - 24 * 3_600_000);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(meioDia);
  return meioDia;
}
