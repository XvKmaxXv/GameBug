import type { HistoryItem } from "@gamebug/shared";

/** Linha do histórico + `chave` de desempate final: [posição do tipo, número de ordem]. */
export interface HistoryRow extends HistoryItem {
  /** Tipo na ordem pedido, assinatura, lista_desejos; depois o número (ou id da adição) decrescente. */
  chave: readonly [number, number];
}

const PLANO: Record<string, string> = { basico: "Básico", premium: "Premium" };
const CHARGE: Record<string, string> = {
  assinatura: "Assinatura",
  renovacao: "Renovação",
  upgrade: "Upgrade",
  pendencia: "Pagamento da pendência",
};

/** Até 3 nomes na ordem do pedido; com mais, "e mais N". */
export function describeOrder(nomes: string[]): string {
  const resto = nomes.length - 3;
  return resto > 0 ? `${nomes.slice(0, 3).join(", ")} e mais ${resto}` : nomes.join(", ");
}

export function describeCharge(tipo: string, plano: string): string {
  return `${CHARGE[tipo] ?? tipo} — plano ${PLANO[plano] ?? plano}`;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Ordena por data ou valor. Valor: sem valor por último nos dois sentidos; empate → data decrescente;
 * por fim a `chave`, que torna a ordem total (e a paginação estável). `valorComoTexto` compara "R$ 100,00".
 */
export function sortHistory(
  rows: HistoryRow[],
  ordem: "data" | "valor",
  direcao: "desc" | "asc",
  valorComoTexto: boolean,
): HistoryRow[] {
  const sinal = direcao === "asc" ? 1 : -1;
  const t = (r: HistoryRow) => Date.parse(r.data);
  const desempate = (a: HistoryRow, b: HistoryRow) => a.chave[0] - b.chave[0] || b.chave[1] - a.chave[1];
  const porData = (a: HistoryRow, b: HistoryRow) => t(b) - t(a) || desempate(a, b);
  return [...rows].sort((a, b) => {
    if (ordem === "data") return sinal * (t(a) - t(b)) || desempate(a, b);
    if (a.valor === null || b.valor === null) {
      return a.valor === b.valor ? porData(a, b) : a.valor === null ? 1 : -1;
    }
    let cmp: number;
    if (valorComoTexto) {
      const x = brl.format(a.valor);
      const y = brl.format(b.valor);
      cmp = x < y ? -1 : x > y ? 1 : 0;
    } else {
      cmp = a.valor - b.valor;
    }
    return sinal * cmp || porData(a, b);
  });
}

/** A página (10 linhas). `repete` é o desvio do bug: a janela recua 1 da página 2 em diante. */
export function pageSlice<T>(rows: T[], pagina: number, repete: boolean): T[] {
  const inicio = (pagina - 1) * 10;
  const fim = Math.min(inicio + 10, rows.length);
  return repete && pagina >= 2 ? rows.slice(inicio - 1, fim - 1) : rows.slice(inicio, fim);
}
