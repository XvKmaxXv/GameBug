/** Regra de um cupom (docs/produto/05-carrinho-e-compra.md). Valores em centavos. */
export type CouponRule =
  | { readonly tipo: "percentual"; readonly pct: number; readonly umaVez?: true }
  | { readonly tipo: "fixo"; readonly centavos: number; readonly minimoCentavos: number }
  | { readonly tipo: "expirado" };

/** Os cupons do produto, pelo código normalizado (maiúsculas, sem espaços nas pontas). */
export const COUPONS: Readonly<Record<string, CouponRule>> = {
  BEMVINDO10: { tipo: "percentual", pct: 10 },
  MENOS20: { tipo: "fixo", centavos: 2000, minimoCentavos: 10000 },
  VERAO2025: { tipo: "expirado" },
  UMAVEZ: { tipo: "percentual", pct: 15, umaVez: true },
};

export const CUPOM_INVALIDO = "Cupom inválido.";
export const CUPOM_EXPIRADO = "Este cupom expirou.";
export const CUPOM_SO_PROMOCAO = "Este cupom não vale para jogos em promoção.";
export const CUPOM_SO_ALUGUEL = "Este cupom não vale para aluguéis.";
export const CUPOM_MINIMO = "Este cupom vale para compras a partir de R$ 100,00.";
export const CUPOM_JA_USADO = "Você já usou este cupom.";
export const CARRINHO_VAZIO = "Seu carrinho está vazio.";
