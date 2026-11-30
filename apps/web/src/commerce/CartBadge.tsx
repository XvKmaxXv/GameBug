import { useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { t } from "@/i18n/pt-BR";
import { BADGE_LAZY } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { useCart } from "./useCart";

/** Link do carrinho com a quantidade de itens (só para quem tem login). */
export function CartBadge() {
  const { data } = useCart();
  const { me } = useAuth();
  const variacao = useVariant(BADGE_LAZY);
  const topo = useRef({ sessao: "", valor: 0 });
  const sessao = me?.sessao.id ?? "";
  if (topo.current.sessao !== sessao) topo.current = { sessao, valor: 0 };

  const real = data?.quantidade;
  let mostrada = real;
  if (real !== undefined) {
    topo.current.valor = Math.max(topo.current.valor, real);
    if (variacao) mostrada = topo.current.valor;
  }

  return (
    <Link
      to="/carrinho"
      data-testid="header-carrinho"
      aria-label={mostrada === undefined ? t.carrinho.titulo : t.carrinho.rotulo(mostrada)}
      className="flex items-center gap-1 rounded-md px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.8L19 8H6M9 20h.01M17 20h.01"
        />
      </svg>
      {mostrada !== undefined && mostrada > 0 && (
        <span
          aria-hidden="true"
          className="rounded-full bg-violet-600 px-1.5 text-xs font-semibold text-white"
        >
          {mostrada}
        </span>
      )}
    </Link>
  );
}
