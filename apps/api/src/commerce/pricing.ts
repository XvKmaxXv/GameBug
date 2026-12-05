// ⚠️ Os ramos `acumulaPromo`, `truncaPorItem` e `cupomNoAluguel` são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import {
  CARRINHO_VAZIO,
  CUPOM_EXPIRADO,
  CUPOM_MINIMO,
  CUPOM_SO_ALUGUEL,
  CUPOM_SO_PROMOCAO,
  type CouponRule,
} from "./coupons";

export interface PricedItem {
  readonly vigenteCentavos: number;
  readonly emPromocao: boolean;
  /** Item de aluguel (compra: false). O aluguel nunca entra em promoção. */
  readonly aluguel: boolean;
}

export interface PricingOptions {
  /** Bug CHK_CUPOM_ACUMULA_PROMO: a base do cupom inclui os itens em promoção. */
  readonly acumulaPromo: boolean;
  /** Bug CHK_TOTAL_CENTAVO: percentual item a item, truncado. */
  readonly truncaPorItem: boolean;
  /** Bug RNT_CUPOM_NO_ALUGUEL: os aluguéis entram na base do cupom. */
  readonly cupomNoAluguel: boolean;
}

/** Totais do carrinho, em centavos. `recusa` é o motivo de o cupom não valer (o desconto fica 0). */
export interface PriceResult {
  readonly subtotal: number;
  readonly base: number;
  readonly desconto: number;
  readonly total: number;
  readonly recusa: string | null;
}

/**
 * Cálculo puro do carrinho. Correto: a base do cupom é a soma dos itens de compra sem promoção (o aluguel fica fora); o percentual é
 * calculado uma vez sobre a base, arredondado para o centavo mais próximo (meio centavo para cima);
 * o fixo só vale com a base no mínimo; o desconto nunca passa da base.
 */
export function priceCart(
  itens: readonly PricedItem[],
  cupom: CouponRule | null,
  opts: PricingOptions,
): PriceResult {
  const subtotal = itens.reduce((s, i) => s + i.vigenteCentavos, 0);
  // ⚠️ Bug proposital (CHK_CUPOM_ACUMULA_PROMO): a base inclui os itens em promoção.
  // ⚠️ Bug proposital (RNT_CUPOM_NO_ALUGUEL): a base inclui os aluguéis.
  const daBase = itens.filter((i) => (i.aluguel ? opts.cupomNoAluguel : opts.acumulaPromo || !i.emPromocao));
  const base = daBase.reduce((s, i) => s + i.vigenteCentavos, 0);
  const sem = (recusa: string | null): PriceResult => ({
    subtotal,
    base,
    desconto: 0,
    total: subtotal,
    recusa,
  });

  if (!cupom) return sem(null);
  if (cupom.tipo === "expirado") return sem(CUPOM_EXPIRADO);
  if (itens.length === 0) return sem(CARRINHO_VAZIO);
  if (base === 0) return sem(itens.some((i) => !i.aluguel) ? CUPOM_SO_PROMOCAO : CUPOM_SO_ALUGUEL);

  let desconto: number;
  if (cupom.tipo === "fixo") {
    if (base < cupom.minimoCentavos) return sem(CUPOM_MINIMO);
    desconto = cupom.centavos;
  } else if (opts.truncaPorItem) {
    // ⚠️ Bug proposital (CHK_TOTAL_CENTAVO): desconto item a item, truncado, em vez de uma vez sobre a base.
    // O truncamento só mexe nas compras; os aluguéis da base (RNT_CUPOM_NO_ALUGUEL) saem de uma vez.
    const alugueis = daBase.filter((i) => i.aluguel).reduce((s, i) => s + i.vigenteCentavos, 0);
    desconto =
      daBase
        .filter((i) => !i.aluguel)
        .reduce((s, i) => s + Math.floor((i.vigenteCentavos * cupom.pct) / 100), 0) +
      Math.round((alugueis * cupom.pct) / 100);
  } else {
    desconto = Math.round((base * cupom.pct) / 100);
  }
  desconto = Math.min(desconto, base);
  return { subtotal, base, desconto, total: subtotal - desconto, recusa: null };
}
