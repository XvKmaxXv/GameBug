import type { HistoryItem } from "@gamebug/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatBRL } from "@/catalog/Price";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/pt-BR";
import { formatDay } from "@/lib/dates";
import { TABLE_WIDE } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { fetchHistory, HISTORY_KEY, type HistoryDirection, type HistoryOrder } from "./api";

export const HISTORY_MOBILE_QUERY = "(max-width: 639px)";

const h = t.historico;
const campo = (v: string | null) => v ?? h.vazioCampo;
const valorTexto = (i: HistoryItem) => (i.valor === null ? h.vazioCampo : formatBRL(i.valor));
/** Chave de cada linha pelo conteúdo (o item não tem id); iguais ganham um contador. */
function chaves(itens: readonly HistoryItem[]): string[] {
  const vistas = new Map<string, number>();
  return itens.map((i) => {
    const base = `${i.tipo}|${i.numero ?? ""}|${i.data}|${i.descricao}`;
    const n = vistas.get(base) ?? 0;
    vistas.set(base, n + 1);
    return n === 0 ? base : `${base}|${n}`;
  });
}
const statusTexto = (i: HistoryItem) =>
  i.status === null ? h.vazioCampo : (h.statusCodigos[i.status] ?? i.status);

export function HistoryTable() {
  const [pagina, setPagina] = useState(1);
  const [ordem, setOrdem] = useState<HistoryOrder>("data");
  const [direcao, setDirecao] = useState<HistoryDirection>("desc");
  const celular = useMediaQuery(HISTORY_MOBILE_QUERY);
  const larga = useVariant(TABLE_WIDE);

  const { data, isError } = useQuery({
    queryKey: [...HISTORY_KEY, pagina, ordem, direcao],
    queryFn: () => fetchHistory(pagina, ordem, direcao),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  const ordenar = (nova: HistoryOrder, dir: HistoryDirection) => {
    setOrdem(nova);
    setDirecao(dir);
    setPagina(1);
  };
  const clicar = (coluna: HistoryOrder) =>
    ordenar(coluna, coluna === ordem ? (direcao === "desc" ? "asc" : "desc") : "desc");
  const sort = (coluna: HistoryOrder) =>
    coluna !== ordem ? "none" : direcao === "desc" ? "descending" : "ascending";

  // Página além da última (o histórico encolheu, ex.: depois do reset dos dados): vai para a última.
  const ultima = data?.total_paginas ?? 0;
  const alem = data !== undefined && data.itens.length === 0 && ultima > 0 && data.pagina > ultima;
  useEffect(() => {
    if (alem) setPagina(ultima);
  }, [alem, ultima]);

  if (isError) return <p role="alert">{h.erro}</p>;
  if (!data || alem) return <p>{h.carregando}</p>;

  const cartoes = celular && !larga;
  const chave = chaves(data.itens);

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-bold text-white">{h.titulo}</h2>
      {data.itens.length === 0 ? (
        <p className="text-slate-300">{h.vazio}</p>
      ) : (
        <>
          {cartoes ? (
            <>
              <label className="flex flex-col gap-1 text-sm text-slate-300">
                {h.ordenarPor}
                <select
                  className="rounded-md border border-slate-700 bg-slate-900 p-2 text-white"
                  value={`${ordem}:${direcao}`}
                  onChange={(e) => {
                    const [o, d] = e.target.value.split(":") as [HistoryOrder, HistoryDirection];
                    ordenar(o, d);
                  }}
                >
                  {Object.entries(h.ordens).map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <ul className="flex flex-col gap-3">
                {data.itens.map((i, n) => (
                  <li
                    key={chave[n]}
                    className="flex flex-col gap-1 rounded-lg border border-slate-800 p-4 text-sm"
                  >
                    <Linha rotulo={h.data} valor={formatDay(i.data)} />
                    <Linha rotulo={h.tipo} valor={h.tipos[i.tipo]} />
                    <Linha rotulo={h.numero} valor={campo(i.numero)} />
                    <Linha rotulo={h.descricao} valor={i.descricao} />
                    <Linha rotulo={h.valor} valor={valorTexto(i)} />
                    <Linha rotulo={h.status} valor={statusTexto(i)} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className={larga && celular ? undefined : "overflow-x-auto"}>
              <table className={`w-full text-left text-sm ${larga && celular ? "min-w-[720px]" : ""}`}>
                <caption className="sr-only">{h.legenda}</caption>
                <thead className="text-slate-400">
                  <tr>
                    <th scope="col" aria-sort={sort("data")} className="p-2">
                      <button type="button" onClick={() => clicar("data")}>
                        {h.data}
                      </button>
                    </th>
                    <th scope="col" className="p-2">
                      {h.tipo}
                    </th>
                    <th scope="col" className="p-2">
                      {h.numero}
                    </th>
                    <th scope="col" className="p-2">
                      {h.descricao}
                    </th>
                    <th scope="col" aria-sort={sort("valor")} className="p-2">
                      <button type="button" onClick={() => clicar("valor")}>
                        {h.valor}
                      </button>
                    </th>
                    <th scope="col" className="p-2">
                      {h.status}
                    </th>
                  </tr>
                </thead>
                <tbody className="text-slate-200">
                  {data.itens.map((i, n) => (
                    <tr key={chave[n]} className="border-t border-slate-800">
                      <td className="p-2">{formatDay(i.data)}</td>
                      <td className="p-2">{h.tipos[i.tipo]}</td>
                      <td className="p-2">{campo(i.numero)}</td>
                      <td className="p-2">{i.descricao}</td>
                      <td className="p-2">{valorTexto(i)}</td>
                      <td className="p-2">{statusTexto(i)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <nav className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={data.pagina <= 1}
              onClick={() => setPagina(data.pagina - 1)}
            >
              {h.anterior}
            </Button>
            <span className="text-sm text-slate-300">{h.pagina(data.pagina, data.total_paginas)}</span>
            <Button
              type="button"
              variant="outline"
              disabled={data.pagina >= data.total_paginas}
              onClick={() => setPagina(data.pagina + 1)}
            >
              {h.proxima}
            </Button>
          </nav>
        </>
      )}
    </section>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-400">{rotulo}</span>
      <span className="text-right text-slate-100">{valor}</span>
    </div>
  );
}
