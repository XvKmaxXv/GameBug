import type { Cart } from "@gamebug/shared";

interface Entrada {
  id: number;
  slug: string;
  preco: number;
  promo?: number;
}

/** Carrinho de teste (sem cupom) com os itens informados. */
export function cart(itens: Entrada[], over: Partial<Cart> = {}): Cart {
  const lista = itens.map((i) => ({
    jogo_id: i.id,
    slug: i.slug,
    nome: `Jogo ${i.slug}`,
    preco: i.preco,
    preco_promocional: i.promo ?? null,
    em_promocao: i.promo !== undefined,
    preco_vigente: i.promo ?? i.preco,
    tipo: "compra" as const,
    dias: null,
    inicio: null,
    ultimo_dia: null,
    renovacao_de: null,
  }));
  const subtotal = lista.reduce((a, i) => a + i.preco_vigente, 0);
  return {
    itens: lista,
    quantidade: lista.length,
    subtotal,
    cupom: null,
    desconto_cupom: 0,
    total: subtotal,
    aviso_cupom: null,
    agora: "2026-01-10T12:00:00.000Z",
    ...over,
  };
}
