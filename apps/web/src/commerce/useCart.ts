import type { Cart } from "@gamebug/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthProvider";
import { addToCart, applyCoupon, CART_KEY, fetchCart, removeCoupon, removeFromCart } from "./api";

/**
 * Carrinho da sessão (só com login) e as ações que o alteram. A resposta de cada ação vai direto
 * para o cache, sem nova leitura: assim o aviso do cupom que ela trouxe não se perde.
 */
export function useCart() {
  const { status } = useAuth();
  const client = useQueryClient();
  const query = useQuery({ queryKey: CART_KEY, queryFn: fetchCart, enabled: status === "logado" });

  const gravar = async (chamada: Promise<Cart>) => {
    const cart = await chamada;
    client.setQueryData(CART_KEY, cart);
    return cart;
  };

  return {
    ...query,
    adicionar: (jogoId: number) => gravar(addToCart(jogoId)),
    remover: (jogoId: number) => gravar(removeFromCart(jogoId)),
    aplicarCupom: (codigo: string) => gravar(applyCoupon(codigo)),
    removerCupom: () => gravar(removeCoupon()),
  };
}
