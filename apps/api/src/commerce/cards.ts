import { brasiliaMidnight, isExpiryValid, parseExpiry } from "@gamebug/shared";

export const RECUSADO_EMISSOR = "Pagamento recusado pelo emissor.";
export const SALDO_INSUFICIENTE = "Saldo insuficiente.";
export const CARTAO_VENCIDO = "Cartão vencido.";
export const DADOS_INVALIDOS = "Os dados enviados são inválidos.";

/**
 * Cartões mágicos recusados na hora (docs/produto/05-carrinho-e-compra.md): no checkout, ao assinar,
 * ao trocar o cartão e no upgrade. Qualquer outro número válido aprova.
 */
const RECUSAS: Readonly<Record<string, string>> = {
  "4000000000000002": RECUSADO_EMISSOR,
  "4000000000009995": SALDO_INSUFICIENTE,
};
/** Aprova na hora, mas recusa toda cobrança no cartão salvo da assinatura (docs/produto/07-assinatura.md). */
const RECUSA_RENOVACAO = "4000000000000341";

/** Resultado de um número de cartão (espaços ignorados). */
export function cardOutcome(numero: string): { recusaImediata: string | null; recusaRenovacao: boolean } {
  const n = numero.replace(/ /g, "");
  return { recusaImediata: RECUSAS[n] ?? null, recusaRenovacao: n === RECUSA_RENOVACAO };
}

/** Motivo de uma recusa imediata pelos 4 últimos dígitos (só os cartões mágicos recusam). */
export function refusalByLast4(final: string): string {
  return Object.entries(RECUSAS).find(([n]) => n.slice(-4) === final)?.[1] ?? RECUSADO_EMISSOR;
}

/** Validade `MM/AA` já vencida às 00:00 (Brasília) do dia `AAAA-MM-DD`. */
export function isCardExpiredOn(validade: string, dia: string): boolean {
  const v = parseExpiry(validade);
  return v === null || !isExpiryValid(v, brasiliaMidnight(dia));
}
