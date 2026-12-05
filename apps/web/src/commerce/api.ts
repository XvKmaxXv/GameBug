import type {
  Cart,
  CheckoutRequest,
  Library,
  Order,
  OrderSummary,
  PatchCartItem,
  PlayResponse,
  Rental,
} from "@gamebug/shared";
import { apiFetch, apiPost } from "@/api/client";

/** Chave do carrinho no cache: toda mutação do carrinho grava a resposta aqui. */
export const CART_KEY = ["cart"] as const;

export const ORDERS_KEY = ["orders"] as const;
export const LIBRARY_KEY = ["library"] as const;
export const RENTALS_KEY = ["rentals"] as const;
export const LIBRARY_GAME_KEY = ["library-game"] as const;

export const fetchCart = () => apiFetch<Cart>("/cart");
export const addToCart = (jogoId: number) => apiPost<Cart>("/cart/items", { jogo_id: jogoId });
export const removeFromCart = (jogoId: number) =>
  apiFetch<Cart>(`/cart/items/${jogoId}`, { method: "DELETE" });
export const applyCoupon = (codigo: string) => apiPost<Cart>("/cart/coupon", { codigo });
export const removeCoupon = () => apiFetch<Cart>("/cart/coupon", { method: "DELETE" });

/** A mesma chave devolve o mesmo pedido (a tela gera uma por tentativa de compra). */
export const checkout = (body: CheckoutRequest, key: string) =>
  apiFetch<Order>("/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });

export const fetchOrders = () => apiFetch<OrderSummary[]>("/orders");
export const fetchOrder = (id: string) => apiFetch<Order>(`/orders/${encodeURIComponent(id)}`);
export const confirmPix = (id: string) => apiPost<Order>(`/orders/${encodeURIComponent(id)}/pix/confirm`);
export const fetchLibrary = () => apiFetch<Library>("/library");

/** Aluguel no carrinho: `inicio` é o dia `AAAA-MM-DD`. */
export const addRental = (jogoId: number, dias: number, inicio: string) =>
  apiPost<Cart>("/cart/items", { jogo_id: jogoId, tipo: "aluguel", dias, inicio });
export const patchCartItem = (jogoId: number, body: PatchCartItem) =>
  apiFetch<Cart>(`/cart/items/${jogoId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
/** Renovação: entra no carrinho (201) e devolve o carrinho. */
export const renewRental = (id: string, dias: number) =>
  apiPost<Cart>(`/rentals/${encodeURIComponent(id)}/renew`, { dias });
export const fetchRentals = () => apiFetch<Rental[]>("/rentals");
export const play = (jogoId: number) => apiPost<PlayResponse>(`/library/${jogoId}/play`);
