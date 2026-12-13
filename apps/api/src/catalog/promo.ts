const DIA_MS = 86_400_000;

/** Fim da promoção de um jogo: `promoDias` dias depois do início da sessão (a promoção é por sessão). */
export function promoEndsAt(startedAt: Date, promoDias: number): Date {
  return new Date(startedAt.getTime() + promoDias * DIA_MS);
}
