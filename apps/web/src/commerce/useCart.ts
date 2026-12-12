import type { Cart, PatchCartItem } from "@gamebug/shared";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NetworkError } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import {
  addRental,
  addToCart,
  applyCoupon,
  CART_KEY,
  fetchCart,
  LIBRARY_KEY,
  patchCartItem,
  ORDERS_KEY,
  removeCoupon,
  removeFromCart,
  renewRental,
  RENTALS_KEY,
} from "./api";
import { WISHLIST_KEY } from "@/wishlist/api";
import { HISTORY_KEY, PROFILE_KEY } from "@/profile/api";
import { CHARGES_KEY, PLANS_KEY, SUBSCRIPTION_KEY } from "@/subscription/api";

export const RAIZES = [
  CART_KEY[0],
  ORDERS_KEY[0],
  LIBRARY_KEY[0],
  RENTALS_KEY[0],
  SUBSCRIPTION_KEY[0],
  CHARGES_KEY[0],
  PLANS_KEY[0],
  WISHLIST_KEY[0],
  PROFILE_KEY[0],
  HISTORY_KEY[0],
] as readonly unknown[];

/** Descarta o que o cache guarda das compras quando a sessão deixa de valer (saída, expiração, troca de usuário). */
export function useResetCommerce() {
  const { status, me } = useAuth();
  const client = useQueryClient();
  const sessao = status === "logado" ? (me?.sessao.id ?? "") : "";
  useEffect(() => {
    return () => {
      client.removeQueries({ predicate: (q) => RAIZES.includes(q.queryKey[0]) });
    };
  }, [client, sessao]);
}

/**
 * Carrinho da sessão (só com login) e as ações que o alteram. A resposta de cada ação vai direto
 * para o cache, sem nova leitura: assim o aviso do cupom que ela trouxe não se perde.
 */
export function useCart() {
  const { status } = useAuth();
  const client = useQueryClient();
  const query = useQuery({ queryKey: CART_KEY, queryFn: fetchCart, enabled: status === "logado" });

  const gravar = async (chamada: Promise<Cart>) => {
    try {
      const cart = await chamada;
      client.setQueryData(CART_KEY, cart);
      return cart;
    } catch (e) {
      // Sem resposta, a ação pode ter sido gravada: relê tudo antes que a pessoa tente de novo.
      if (e instanceof NetworkError) void client.invalidateQueries();
      throw e;
    }
  };

  return {
    ...query,
    adicionar: (jogoId: number) => gravar(addToCart(jogoId)),
    alugar: (jogoId: number, dias: number, inicio: string) => gravar(addRental(jogoId, dias, inicio)),
    renovar: (id: string, dias: number) => gravar(renewRental(id, dias)),
    alterar: (jogoId: number, corpo: PatchCartItem) => gravar(patchCartItem(jogoId, corpo)),
    remover: (jogoId: number) => gravar(removeFromCart(jogoId)),
    aplicarCupom: (codigo: string) => gravar(applyCoupon(codigo)),
    removerCupom: () => gravar(removeCoupon()),
  };
}
