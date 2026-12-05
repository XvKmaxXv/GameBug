import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { formatBRL } from "@/catalog/Price";
import { fetchOrders, ORDERS_KEY } from "@/commerce/api";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { formatDay } from "@/lib/dates";

export function OrdersPage() {
  const { status } = useAuth();
  const query = useQuery({ queryKey: ORDERS_KEY, queryFn: fetchOrders, enabled: status === "logado" });
  const { data } = query;

  if (!data) {
    if (query.isError) {
      return (
        <div role="alert" className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-4 py-8">
          <p className="text-red-300">{t.pedidos.erro}</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            {t.pedidos.tentarNovamente}
          </Button>
        </div>
      );
    }
    return (
      <p role="status" className="mx-auto max-w-3xl px-4 py-8 text-slate-400">
        {t.pedidos.carregando}
      </p>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.pedidos.titulo}</h1>
      {data.length === 0 ? (
        <div data-testid="pedidos-vazio" className="flex flex-col items-start gap-3">
          <p className="text-slate-200">{t.pedidos.vazio}</p>
          <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
            {t.pedidos.verJogos}
          </Link>
        </div>
      ) : (
        <ul data-testid="pedidos-lista" className="flex flex-col gap-3">
          {data.map((p) => (
            <li
              key={p.id}
              data-testid={`pedido-${p.numero}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-4"
            >
              <div className="flex flex-col gap-1">
                <Link to={`/pedidos/${p.id}`} className="font-semibold text-white hover:underline">
                  {t.pedidos.numero(p.numero)}
                </Link>
                <span className="text-sm text-slate-400">
                  {formatDay(p.criado_em)} · {t.pedidos.itens(p.quantidade)}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1 text-sm">
                <span className="font-semibold text-white">{formatBRL(p.total)}</span>
                <span className="text-slate-300">{t.pedidos.status[p.status]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
