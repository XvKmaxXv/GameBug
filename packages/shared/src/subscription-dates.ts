import { addDays, diffDays } from "./rental-dates";

export const PLANS = ["basico", "premium"] as const;
export type Plan = (typeof PLANS)[number];

/** Preço mensal em centavos. */
export const PLAN_PRICE: Record<Plan, number> = { basico: 2990, premium: 4990 };
export const PLAN_NAME: Record<Plan, string> = { basico: "Básico", premium: "Premium" };
export const TRIAL_DAYS = 7;
export const PENDING_DAYS = 7;

function lastDayOfMonth(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

const dois = (n: number) => String(n).padStart(2, "0");

/** O dia de cobrança do mês (1..12): `min(âncora, último dia do mês)`, como `AAAA-MM-DD`. */
export function chargeDay(ano: number, mes: number, ancora: number): string {
  return `${ano}-${dois(mes)}-${dois(Math.min(ancora, lastDayOfMonth(ano, mes)))}`;
}

/** O dia de cobrança do mês seguinte ao de `dia`. */
export function nextChargeDay(dia: string, ancora: number): string {
  const ano = Number(dia.slice(0, 4));
  const mes = Number(dia.slice(5, 7));
  return mes === 12 ? chargeDay(ano + 1, 1, ancora) : chargeDay(ano, mes + 1, ancora);
}

/** Dias do período, de `inicio` até a véspera de `proxima`. */
export function periodDays(inicio: string, proxima: string): number {
  return diffDays(proxima, inicio);
}

/** Dias restantes do período, contando hoje. */
export function remainingDays(hoje: string, proxima: string): number {
  return diffDays(proxima, hoje);
}

/** `diferenca × restantes ÷ total` em centavos inteiros, meio centavo para cima, sem ponto flutuante. */
export function prorate(diferenca: number, restantes: number, total: number): number {
  return Math.floor((2 * diferenca * restantes + total) / (2 * total));
}

/** O menor plano que inclui o jogo, ou `null` se ele não está em nenhum. */
export function cheapestPlanFor(planos: readonly Plan[]): Plan | null {
  if (planos.includes("basico")) return "basico";
  if (planos.includes("premium")) return "premium";
  return null;
}

export function planIncludes(plano: Plan, planosDoJogo: readonly Plan[]): boolean {
  return planosDoJogo.includes(plano);
}

/** Último dia do teste grátis iniciado em `hoje` (hoje e os 6 seguintes). */
export function trialEnd(hoje: string): string {
  return addDays(hoje, TRIAL_DAYS - 1);
}

/** Último dia para regularizar uma assinatura pendente desde `pendenteDesde` (ele e os 6 seguintes). */
export function pendingLastDay(pendenteDesde: string): string {
  return addDays(pendenteDesde, PENDING_DAYS - 1);
}
