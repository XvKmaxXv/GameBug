/** Espera injetável: os bugs de lentidão usam isto, e os testes trocam por um espião que não espera. */
export const SLEEP = Symbol("SLEEP");

export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
