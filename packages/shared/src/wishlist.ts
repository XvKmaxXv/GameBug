import { z } from "zod";

/** Máximo de jogos na lista de desejos. */
export const WISHLIST_MAX = 30;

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
  jogo_ids: z.array(jogoId, {
    required_error: "jogo_ids é obrigatório",
    invalid_type_error: "jogo_ids precisa ser uma lista de números inteiros",
  }),
});
export type ReorderWishlist = z.infer<typeof reorderWishlistSchema>;
