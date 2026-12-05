/** Brasília é UTC-3 o ano todo (sem horário de verão): meia-noite lá é 03:00 em UTC. */
export const BRASILIA_UTC_HORAS = 3;

export const RENTAL_DAYS = [3, 7, 14] as const;
export type RentalDays = (typeof RENTAL_DAYS)[number];

const DIA_MS = 24 * 60 * 60 * 1000;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

function parts(dia: string): [number, number, number] {
  const [a = 0, m = 1, d = 1] = dia.split("-").map(Number);
  return [a, m, d];
}

/** Dia de calendário `AAAA-MM-DD` como número de dias desde a época (UTC puro, sem fuso). */
function dayNumber(dia: string): number {
  const [a, m, d] = parts(dia);
  return Math.round(Date.UTC(a, m - 1, d) / DIA_MS);
}

function fromDayNumber(n: number): string {
  const dt = new Date(n * DIA_MS);
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** O dia de Brasília do instante, como `AAAA-MM-DD`. */
export function brasiliaDay(instante: Date): string {
  return fromDayNumber(Math.floor((instante.getTime() - BRASILIA_UTC_HORAS * 3600 * 1000) / DIA_MS));
}

export function addDays(dia: string, n: number): string {
  return fromDayNumber(dayNumber(dia) + n);
}

/** `a − b` em dias. */
export function diffDays(a: string, b: string): number {
  return dayNumber(a) - dayNumber(b);
}

/** 00:00 de Brasília do dia `AAAA-MM-DD`. */
export function brasiliaMidnight(dia: string): Date {
  const [a, m, d] = parts(dia);
  return new Date(Date.UTC(a, m - 1, d, BRASILIA_UTC_HORAS));
}

/** Aceita `AAAA-MM-DD` de uma data real; devolve o próprio texto ou null. */
export function parseDay(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return dt.getUTCFullYear() === Number(m[1]) &&
    dt.getUTCMonth() === Number(m[2]) - 1 &&
    dt.getUTCDate() === Number(m[3])
    ? v
    : null;
}

/** `DD/MM/AAAA`. */
export function formatDayBr(dia: string): string {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

/** Cobre de `inicio` a `inicio + dias − 1`; vence às 00:00 (Brasília) de `inicio + dias`. */
export function rentalCoverage(inicio: string, dias: number): { ultimoDia: string; venceEm: Date } {
  return { ultimoDia: addDays(inicio, dias - 1), venceEm: brasiliaMidnight(addDays(inicio, dias)) };
}

export type RentalStatus = "agendado" | "ativo" | "expirado" | "encerrado";

export function rentalStatus(
  r: { comecaEm: Date; venceEm: Date; encerradoEm: Date | null },
  agora: Date,
): RentalStatus {
  if (r.encerradoEm) return "encerrado";
  if (agora.getTime() < r.comecaEm.getTime()) return "agendado";
  if (agora.getTime() >= r.venceEm.getTime()) return "expirado";
  return "ativo";
}

/** Dias de Brasília entre hoje e o dia do vencimento, sem limite (o chamador zera fora do `ativo`). */
export function daysLeft(venceEm: Date, agora: Date): number {
  return diffDays(brasiliaDay(venceEm), brasiliaDay(agora));
}
