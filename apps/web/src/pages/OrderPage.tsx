import { formatDayBr, type Order } from "@gamebug/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { formatBRL, Price } from "@/catalog/Price";
import {
  confirmPix,
  fetchOrder,
  LIBRARY_GAME_KEY,
  LIBRARY_KEY,
  ORDERS_KEY,
  RENTALS_KEY,
} from "@/commerce/api";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { formatDateTime } from "@/lib/dates";
import { WISHLIST_KEY } from "@/wishlist/api";

export function OrderPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const { status } = useAuth();
  const client = useQueryClient();
  const key = [...ORDERS_KEY, id] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchOrder(id),
    enabled: status === "logado",
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
  });
  const [copia, setCopia] = useState<"ok" | "falhou" | null>(null);
  const [erroSimular, setErroSimular] = useState<string | null>(null);
  // "Tentar de novo" relê o pedido antes de repetir: um Pix que já foi pago não é confirmado de novo.
  const retry = useRetry(() => client.invalidateQueries({ queryKey: key }));

  const simular = useMutation({
    mutationFn: () => confirmPix(id),
    onMutate: () => retry.limpar(),
    onSuccess: (pedido) => {
      setErroSimular(null);
      client.setQueryData(key, pedido);
      void client.invalidateQueries({ queryKey: ORDERS_KEY });
      void client.invalidateQueries({ queryKey: LIBRARY_KEY });
      void client.invalidateQueries({ queryKey: RENTALS_KEY });
      void client.invalidateQueries({ queryKey: LIBRARY_GAME_KEY });
      void client.invalidateQueries({ queryKey: WISHLIST_KEY });
    },
    onError: (e) => {
      setErroSimular(errorMessage(e));
      retry.falhou(e, async () => {
        if (client.getQueryData<Order>(key)?.status !== "aguardando_pagamento") {
          setErroSimular(null);
          retry.limpar();
          return;
        }
        await simular.mutateAsync().catch(() => {});
      });
      // O pedido pode ter mudado (ex.: o Pix expirou): recarrega o detalhe e a lista.
      void client.invalidateQueries({ queryKey: ORDERS_KEY });
    },
  });

  const { data } = query;
  if (!data) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return (
        <div className="mx-auto flex max-w-3xl flex-col items-start gap-3 px-4 py-8">
          <p className="text-slate-200">{t.pedidos.naoEncontrado}</p>
          <Link to="/pedidos" className="text-violet-300 underline hover:text-violet-200">
            {t.pedidos.voltar}
          </Link>
        </div>
      );
    }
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

  const concluido = (location.state as { concluido?: boolean } | null)?.concluido === true;
  // O desconto é a diferença entre subtotal e total, não o campo desconto_cupom.
  const desconto = data.subtotal - data.total;
  const pix = data.pagamento.tipo === "pix" ? data.pagamento : null;

  const copiar = async () => {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix.codigo);
      setCopia("ok");
    } catch {
      // Sem permissão ou sem a API (página fora de HTTPS): a pessoa copia o código à mão.
      setCopia("falhou");
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">
        <span data-testid="pedido-numero">{t.pedidos.numero(data.numero)}</span>
      </h1>
      {concluido && (
        <p
          role="status"
          data-testid="pedido-concluido"
          className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200"
        >
          {t.pedidos.concluido}
        </p>
      )}
      <p data-testid="pedido-status" className="text-slate-200">
        {t.pedidos.status[data.status]}
      </p>

      <ul className="flex flex-col gap-3">
        {data.itens.map((item) => (
          <li
            key={item.jogo_id}
            data-testid={`pedido-item-${item.slug}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-4"
          >
            <div className="flex flex-col gap-1">
              <Link to={`/jogos/${item.slug}`} className="font-semibold text-white hover:underline">
                {item.nome}
              </Link>
              {item.tipo === "aluguel" && item.dias !== null && item.ultimo_dia !== null && (
                <span data-testid={`pedido-item-${item.slug}-periodo`} className="text-sm text-slate-300">
                  {item.renovacao
                    ? t.aluguel.resumoRenovacao(item.dias, formatDayBr(item.ultimo_dia))
                    : item.inicio !== null
                      ? t.aluguel.resumo(item.dias, formatDayBr(item.inicio), formatDayBr(item.ultimo_dia))
                      : null}
                </span>
              )}
            </div>
            <Price
              preco={item.preco_original}
              promocional={item.preco_pago}
              emPromocao={item.preco_original !== item.preco_pago}
              variacao={false}
            />
          </li>
        ))}
      </ul>

      <dl className="flex flex-col gap-1 rounded-lg border border-slate-800 p-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-400">{t.pedidos.subtotal}</dt>
          <dd data-testid="pedido-subtotal" className="text-slate-100">
            {formatBRL(data.subtotal)}
          </dd>
        </div>
        {desconto > 0 && (
          <div className="flex justify-between">
            <dt className="text-slate-400">
              {data.cupom ? `${t.pedidos.desconto} (${data.cupom})` : t.pedidos.desconto}
            </dt>
            <dd data-testid="pedido-desconto" className="text-emerald-300">
              - {formatBRL(desconto)}
            </dd>
          </div>
        )}
        <div className="flex justify-between text-lg font-semibold text-white">
          <dt>{t.pedidos.total}</dt>
          <dd data-testid="pedido-total">{formatBRL(data.total)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-400">{t.pedidos.pagamento}</dt>
          <dd data-testid="pedido-pagamento" className="text-slate-100">
            {data.pagamento.tipo === "cartao"
              ? t.pedidos.cartao(data.pagamento.final, data.pagamento.parcelas)
              : t.pedidos.pix}
          </dd>
        </div>
      </dl>

      {erroSimular && (
        <p role="alert" className="text-sm text-red-300">
          {erroSimular}
        </p>
      )}
      {erroSimular && <RetryButton retry={retry} disabled={simular.isPending} />}
      {pix && data.status === "aguardando_pagamento" && (
        <section className="flex flex-col gap-3 rounded-lg border border-slate-800 p-4">
          <h2 className="text-lg font-semibold text-white">{t.pedidos.pixCodigo}</h2>
          <code data-testid="pedido-pix-codigo" className="break-all rounded bg-slate-900 p-2 text-sm">
            {pix.codigo}
          </code>
          <p className="text-sm text-slate-400">{t.pedidos.pixPrazo(formatDateTime(pix.expira_em))}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              data-testid="pedido-pix-copiar"
              onClick={() => void copiar()}
            >
              {t.pedidos.copiar}
            </Button>
            {copia === "ok" && (
              <span role="status" className="text-sm text-emerald-300">
                {t.pedidos.copiado}
              </span>
            )}
            {copia === "falhou" && (
              <span role="alert" className="text-sm text-red-300">
                {t.pedidos.copiaFalhou}
              </span>
            )}
            <Button
              type="button"
              data-testid="pedido-pix-simular"
              disabled={simular.isPending}
              onClick={() => simular.mutate()}
            >
              {simular.isPending ? t.pedidos.simulando : t.pedidos.simular}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
