import { z } from "zod";

/** Máximo de jogos na lista de desejos. */
export const WISHLIST_MAX = 30;
/** `PUT /api/wishlist/order` com uma lista que não é a da sessão (outros jogos, outra contagem ou longa demais). */
export const WISHLIST_ORDEM_DIFERENTE = "A lista enviada não corresponde à sua lista de desejos.";

const jogoId = z
  .number({
    required_error: "jogo_id é obrigatório",
    invalid_type_error: "jogo_id precisa ser um número inteiro",
  })
  .int("jogo_id precisa ser um número inteiro");

/** Item de `GET /api/wishlist` (a capa é desenhada no navegador a partir do `slug`). */
export const wishlistItemSchema = z.object({
  jogo_id: z.number().int(),
  slug: z.string(),
  nome: z.string(),
  /** 1..N, na ordem da lista. */
  posicao: z.number().int(),
  /** Preço vigente no relógio da sessão, em reais. */
  preco: z.number(),
  /** Preço cheio, só quando o jogo está em promoção. */
  preco_original: z.number().nullable(),
  em_promocao: z.boolean(),
  adicionado_em: z.string().datetime({ offset: true }),
});
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

export const addWishlistSchema = z.object({ jogo_id: jogoId });
export type AddWishlist = z.infer<typeof addWishlistSchema>;

export const reorderWishlistSchema = z.object({
  // Nenhuma lista passa de WISHLIST_MAX (o limite vale até com jogo repetido): uma maior nunca é a da sessão.
  jogo_ids: z
    .array(jogoId, {
      required_error: "jogo_ids é obrigatório",
      invalid_type_error: "jogo_ids precisa ser uma lista de números inteiros",
    })
    .max(WISHLIST_MAX, WISHLIST_ORDEM_DIFERENTE),
});
export type ReorderWishlist = z.infer<typeof reorderWishlistSchema>;
