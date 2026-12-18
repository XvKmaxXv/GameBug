import { WISHLIST_MAX, WISHLIST_ORDEM_DIFERENTE, reorderWishlistSchema } from "@gamebug/shared";
import { describe, expect, it } from "vitest";

describe("reorderWishlistSchema", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  it(`aceita até ${WISHLIST_MAX} jogos (o tamanho máximo da lista)`, () => {
    expect(reorderWishlistSchema.safeParse({ jogo_ids: ids(WISHLIST_MAX) }).success).toBe(true);
    expect(reorderWishlistSchema.safeParse({ jogo_ids: [] }).success).toBe(true);
  });

  it("recusa mais jogos do que cabem na lista, com a mensagem da lista diferente", () => {
    for (const n of [WISHLIST_MAX + 1, 100_000]) {
      const r = reorderWishlistSchema.safeParse({ jogo_ids: ids(n) });
      expect(r.success, String(n)).toBe(false);
      if (!r.success) {
        expect(r.error.issues).toHaveLength(1);
        expect(r.error.issues[0]).toMatchObject({ path: ["jogo_ids"], message: WISHLIST_ORDEM_DIFERENTE });
      }
    }
  });
});
