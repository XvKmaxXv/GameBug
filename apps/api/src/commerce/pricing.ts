// ⚠️ Os ramos `acumulaPromo` e `truncaPorItem` são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { CARRINHO_VAZIO, CUPOM_EXPIRADO, CUPOM_MINIMO, CUPOM_SO_PROMOCAO, type CouponRule } from "./coupons";

export interface PricedItem {
  readonly vigenteCentavos: number;
  readonly emPromocao: boolean;
}

export interface PricingOptions {
  /** Bug CHK_CUPOM_ACUMULA_PROMO: a base do cupom inclui os itens em promoção. */
  readonly acumulaPromo: boolean;
  /** Bug CHK_TOTAL_CENTAVO: percentual item a item, truncado. */
  readonly truncaPorItem: boolean;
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
 * Cálculo puro do carrinho. Correto: a base do cupom é a soma dos itens sem promoção; o percentual é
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
  const daBase = opts.acumulaPromo ? itens : itens.filter((i) => !i.emPromocao);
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
  if (base === 0) return sem(CUPOM_SO_PROMOCAO);

  let desconto: number;
  if (cupom.tipo === "fixo") {
    if (base < cupom.minimoCentavos) return sem(CUPOM_MINIMO);
    desconto = cupom.centavos;
  } else if (opts.truncaPorItem) {
    // ⚠️ Bug proposital (CHK_TOTAL_CENTAVO): desconto item a item, truncado, em vez de uma vez sobre a base.
    desconto = daBase.reduce((s, i) => s + Math.floor((i.vigenteCentavos * cupom.pct) / 100), 0);
  } else {
    desconto = Math.round((base * cupom.pct) / 100);
  }
  desconto = Math.min(desconto, base);
  return { subtotal, base, desconto, total: subtotal - desconto, recusa: null };
}
