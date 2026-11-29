/**
 * Relógio de teste por sessão. TODA regra de negócio com data lê `now(sessão)`, nunca `new Date()` direto.
 * O relógio só anda para frente (com reset), até 3650 dias no total.
 */
export interface ClockState {
  readonly clockOffsetSeconds: number;
}

export const MAX_OFFSET_SECONDS = 3650 * 86400;

export class InvalidClockAdvanceError extends Error {
  constructor(message = "Avanço inválido: informe um valor positivo de até 3650 dias no total.") {
    super(message);
    this.name = "InvalidClockAdvanceError";
  }
}

export function now(state: ClockState, realNow: Date = new Date()): Date {
  return new Date(realNow.getTime() + state.clockOffsetSeconds * 1000);
}

/** Estado do relógio do LOGIN de uma sessão (prazos do token, inatividade e duração máxima). */
export interface AuthClockState {
  readonly authClockOffsetSeconds: number;
}

/**
 * Hora do relógio do login. Separado do relógio do produto: avançar dias para testar um aluguel
 * não pode derrubar a sessão. Só anda junto quando o avanço pede `afeta_login`.
 */
export function authNow(state: AuthClockState, realNow: Date = new Date()): Date {
  return new Date(realNow.getTime() + state.authClockOffsetSeconds * 1000);
}

/** Devolve o novo `clockOffsetSeconds` depois de avançar `delta`. */
export function advance(
  state: ClockState,
  delta: { days?: number; hours?: number; minutes?: number },
): number {
  const { days = 0, hours = 0, minutes = 0 } = delta;
  for (const v of [days, hours, minutes]) {
    if (!Number.isInteger(v) || v < 0) throw new InvalidClockAdvanceError();
  }
  const seconds = days * 86400 + hours * 3600 + minutes * 60;
  const next = state.clockOffsetSeconds + seconds;
  if (seconds <= 0 || next > MAX_OFFSET_SECONDS) throw new InvalidClockAdvanceError();
  return next;
}
