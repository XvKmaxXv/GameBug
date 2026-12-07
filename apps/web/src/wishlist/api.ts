import type { WishlistItem } from "@gamebug/shared";
import { apiFetch, apiPost } from "@/api/client";

/** Chave da lista de desejos no cache. */
export const WISHLIST_KEY = ["wishlist"] as const;

export const fetchWishlist = () => apiFetch<WishlistItem[]>("/wishlist");
export const addToWishlist = (jogoId: number) => apiPost<WishlistItem>("/wishlist", { jogo_id: jogoId });
export const removeFromWishlist = (jogoId: number) =>
  apiFetch<void>(`/wishlist/${jogoId}`, { method: "DELETE" });
export const reorderWishlist = (jogoIds: number[]) =>
  apiFetch<WishlistItem[]>("/wishlist/order", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jogo_ids: jogoIds }),
  });
