import type { Cart, CheckoutRequest, Library, LibraryItem, Order, OrderSummary } from "@gamebug/shared";
import { apiFetch, apiPost } from "@/api/client";

/** Chave do carrinho no cache: toda mutação do carrinho grava a resposta aqui. */
export const CART_KEY = ["cart"] as const;

export const ORDERS_KEY = ["orders"] as const;
export const LIBRARY_KEY = ["library"] as const;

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
/** Só os comprados; a aba de alugados vem numa etapa própria da interface. */
export const fetchLibrary = async (): Promise<LibraryItem[]> =>
  (await apiFetch<Library>("/library")).comprados;
