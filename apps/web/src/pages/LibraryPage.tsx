import { brasiliaDay, formatDayBr, pendingLastDay, type Rental } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { fetchGame } from "@/catalog/api";
import { GameCover } from "@/catalog/cover";
import { fetchLibrary, fetchRentals, LIBRARY_GAME_KEY, LIBRARY_KEY, RENTALS_KEY } from "@/commerce/api";
import { PlayButton } from "@/commerce/PlayButton";
import { RentPanel } from "@/commerce/RentPanel";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { fetchSubscription, SUBSCRIPTION_KEY } from "@/subscription/api";
import { DATE_ORDER, LIST_QUIET } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

const ABAS = ["comprados", "alugados", "plano"] as const;
type Aba = (typeof ABAS)[number];
const ORDENS = ["nome", "nome_desc", "recentes"] as const;
type Ordem = (typeof ORDENS)[number];

/** Minúsculas e sem acentos, para a busca não diferenciar maiúsculas nem acentuação. */
export function normalizeSearch(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function filtrarEOrdenar<T extends { nome: string }>(
  itens: T[],
  busca: string,
  ordem: Ordem,
  recencia: ((item: T) => string) | null,
): T[] {
  const termo = normalizeSearch(busca.trim());
  const achados = termo ? itens.filter((i) => normalizeSearch(i.nome).includes(termo)) : [...itens];
  const porNome = (a: T, b: T) => a.nome.localeCompare(b.nome, "pt-BR");
  if (ordem === "nome_desc") return achados.sort((a, b) => porNome(b, a));
  if (ordem === "recentes" && recencia) {
    return achados.sort((a, b) => recencia(b).localeCompare(recencia(a)) || porNome(a, b));
  }
  return achados.sort(porNome);
}

export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const abaParam = params.get("aba");
  const aba: Aba = ABAS.find((a) => a === abaParam) ?? "comprados";
  const ordemParam = params.get("ordem");
  const ordem: Ordem = ORDENS.find((o) => o === ordemParam) ?? "nome";
  const busca = params.get("busca") ?? "";

  const atualizar = (mudancas: { aba?: Aba; busca?: string; ordem?: Ordem }, substituir = false) => {
    const novo = {
      aba: mudancas.aba ?? aba,
      busca: mudancas.busca ?? busca,
      ordem: mudancas.ordem ?? ordem,
    };
    const next = new URLSearchParams();
    if (novo.aba !== "comprados") next.set("aba", novo.aba);
    if (novo.busca) next.set("busca", novo.busca);
    if (novo.ordem !== "nome") next.set("ordem", novo.ordem);
    setParams(next, { replace: substituir });
  };
  const setAba = (a: Aba) => atualizar({ aba: a });
  const refs = useRef<Record<Aba, HTMLButtonElement | null>>({
    comprados: null,
    alugados: null,
    plano: null,
  });

  const mover = (e: KeyboardEvent, atual: Aba) => {
    const i = ABAS.indexOf(atual);
    let destino: Aba | undefined;
    if (e.key === "ArrowRight") destino = ABAS[(i + 1) % ABAS.length];
    else if (e.key === "ArrowLeft") destino = ABAS[(i + ABAS.length - 1) % ABAS.length];
    else if (e.key === "Home") destino = ABAS[0];
    else if (e.key === "End") destino = ABAS[ABAS.length - 1];
    if (!destino) return;
    e.preventDefault();
    setAba(destino);
    refs.current[destino]?.focus();
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.biblioteca.titulo}</h1>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-1 flex-col gap-1 text-sm text-slate-300">
          {t.biblioteca.buscar}
          <input
            type="search"
            value={busca}
            onChange={(e) => atualizar({ busca: e.target.value }, true)}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-white focus-visible:outline-2 focus-visible:outline-violet-400"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate-300">
          {t.biblioteca.ordenarPor}
          <select
            value={ordem}
            onChange={(e) => atualizar({ ordem: e.target.value as Ordem })}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-white focus-visible:outline-2 focus-visible:outline-violet-400"
          >
            {ORDENS.map((o) => (
              <option key={o} value={o}>
                {t.biblioteca.ordens[o]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        role="tablist"
        aria-label={t.biblioteca.abas}
        className="flex gap-2 overflow-x-auto border-b border-slate-800"
      >
        {ABAS.map((id) => (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`aba-${id}`}
            aria-selected={aba === id}
            aria-controls={`painel-${id}`}
            tabIndex={aba === id ? 0 : -1}
            onClick={() => setAba(id)}
            onKeyDown={(e) => mover(e, id)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-violet-400",
              aba === id ? "border-violet-400 text-white" : "border-transparent text-slate-400",
            )}
          >
            {t.biblioteca[id]}
          </button>
        ))}
      </div>
      {ABAS.map((id) => (
        <div key={id} role="tabpanel" id={`painel-${id}`} aria-labelledby={`aba-${id}`} hidden={aba !== id}>
          {aba === id &&
            (id === "comprados" ? (
              <Comprados busca={busca} ordem={ordem} />
            ) : id === "alugados" ? (
              <Alugados busca={busca} ordem={ordem} />
            ) : (
              <DoPlano busca={busca} ordem={ordem} />
            ))}
        </div>
      ))}
    </div>
  );
}

function Vazia({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-slate-200">{texto}</p>
      <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
        {t.biblioteca.verJogos}
      </Link>
    </div>
  );
}

function SemResultado({ busca }: { busca: string }) {
  return <p className="text-slate-200">{t.biblioteca.semResultado(busca.trim())}</p>;
}

type Filtro = { busca: string; ordem: Ordem };

function Erro({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <p className="text-red-300">{t.biblioteca.erro}</p>
      <Button type="button" variant="outline" onClick={onRetry}>
        {t.biblioteca.tentarNovamente}
      </Button>
    </div>
  );
}

function Carregando() {
  return (
    <p role="status" className="text-slate-400">
      {t.biblioteca.carregando}
    </p>
  );
}

function Comprados({ busca, ordem }: Filtro) {
  const { status } = useAuth();
  const query = useQuery({ queryKey: LIBRARY_KEY, queryFn: fetchLibrary, enabled: status === "logado" });
  const comprados = query.data?.comprados;

  if (!comprados) {
    return query.isError ? <Erro onRetry={() => void query.refetch()} /> : <Carregando />;
  }
  if (comprados.length === 0) return <Vazia texto={t.biblioteca.vazia} />;
  const lista = filtrarEOrdenar(comprados, busca, ordem, (i) => i.comprado_em);
  if (lista.length === 0) return <SemResultado busca={busca} />;
  return (
    <ul className="flex flex-col gap-3">
      {lista.map((item) => (
        <li key={item.jogo_id} className="flex items-center gap-3 rounded-lg border border-slate-800 p-3">
          <Link to={`/jogos/${item.slug}`} className="flex flex-1 items-center gap-4">
            <GameCover slug={item.slug} nome={item.nome} className="h-20 w-16 shrink-0 rounded" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-white">{item.nome}</span>
              <span className="text-sm text-slate-400">
                {t.biblioteca.compradoEm(formatDay(item.comprado_em))}
              </span>
            </div>
          </Link>
          <PlayButton slug={item.slug} />
        </li>
      ))}
    </ul>
  );
}

function DoPlano({ busca, ordem }: Filtro) {
  const { status } = useAuth();
  const query = useQuery({ queryKey: LIBRARY_KEY, queryFn: fetchLibrary, enabled: status === "logado" });
  const doPlano = query.data?.do_plano;
  const pendente = !!doPlano && !doPlano.acesso && doPlano.jogos.length > 0;
  const assinatura = useQuery({ queryKey: SUBSCRIPTION_KEY, queryFn: fetchSubscription, enabled: pendente });

  if (!doPlano) {
    return query.isError ? <Erro onRetry={() => void query.refetch()} /> : <Carregando />;
  }
  if (doPlano.jogos.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-slate-200">{t.biblioteca.semAssinatura}</p>
        <Link to="/assinatura" className="text-violet-300 underline hover:text-violet-200">
          {t.biblioteca.verAssinatura}
        </Link>
      </div>
    );
  }
  const a = assinatura.data;
  // "Adicionados recentemente" no plano ordena por nome: os jogos do plano não têm data de adição.
  const lista = filtrarEOrdenar(doPlano.jogos, busca, ordem, null);
  return (
    <div className="flex flex-col gap-3">
      {/* O aviso espera a assinatura: com o prazo quando ela chega, o texto genérico só se a leitura falhar. */}
      {pendente && !assinatura.isPending && (
        <p role="alert" className="rounded-md border border-amber-500 p-3 text-sm text-amber-200">
          {a?.pendente_desde
            ? t.assinatura.avisoPendente(a.motivo_recusa ?? "", formatDayBr(pendingLastDay(a.pendente_desde)))
            : t.biblioteca.pendente}
        </p>
      )}
      {lista.length === 0 ? (
        <SemResultado busca={busca} />
      ) : (
        <ul className="flex flex-col gap-3">
          {lista.map((item) => (
            <li key={item.jogo_id} className="flex items-center gap-3 rounded-lg border border-slate-800 p-3">
              <Link to={`/jogos/${item.slug}`} className="flex flex-1 items-center gap-4">
                <GameCover slug={item.slug} nome={item.nome} className="h-20 w-16 shrink-0 rounded" />
                <span className="font-semibold text-white">{item.nome}</span>
              </Link>
              <PlayButton slug={item.slug} desativado={!doPlano.acesso} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Alugados({ busca, ordem }: Filtro) {
  const { status } = useAuth();
  const dataInvertida = useVariant(DATE_ORDER);
  const vazioCarregando = useVariant(LIST_QUIET);
  const query = useQuery({ queryKey: RENTALS_KEY, queryFn: fetchRentals, enabled: status === "logado" });
  const alugados = query.data;

  if (!alugados) {
    if (query.isError) return <Erro onRetry={() => void query.refetch()} />;
    return vazioCarregando ? <Vazia texto={t.biblioteca.vaziaAlugados} /> : <Carregando />;
  }
  if (alugados.length === 0) return <Vazia texto={t.biblioteca.vaziaAlugados} />;

  const fmt = (dia: string) => {
    const br = formatDayBr(dia);
    if (!dataInvertida) return br;
    const [d, m, a] = br.split("/");
    return `${m}/${d}/${a}`;
  };
  const lista = filtrarEOrdenar(alugados, busca, ordem, (a) => a.comeca_em);
  if (lista.length === 0) return <SemResultado busca={busca} />;
  return (
    <ul className="flex flex-col gap-3">
      {lista.map((a) => (
        <ItemAlugado key={a.id} aluguel={a} fmt={fmt} />
      ))}
    </ul>
  );
}

function dataDoStatus(a: Rental, fmt: (dia: string) => string): string[] {
  const venceDia = brasiliaDay(new Date(a.vence_em));
  switch (a.status) {
    case "agendado":
      return [t.biblioteca.comecaEm(fmt(a.inicio))];
    case "ativo":
      // Nunca mostra dias negativos, mesmo que a API mande (um aluguel ativo tem ao menos o último dia).
      return [t.biblioteca.venceEm(fmt(venceDia)), t.biblioteca.faltam(Math.max(a.dias_restantes, 0))];
    case "expirado":
      return [t.biblioteca.expirouEm(fmt(venceDia))];
    case "encerrado":
      return [t.biblioteca.compradoEm(fmt(brasiliaDay(new Date(a.encerrado_em ?? a.vence_em))))];
  }
}

function ItemAlugado({ aluguel: a, fmt }: { aluguel: Rental; fmt: (dia: string) => string }) {
  const [renovando, setRenovando] = useState(false);
  const podeRenovar = a.status === "ativo" || a.status === "agendado";
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-slate-800 p-3">
      <div className="flex items-center gap-3">
        <Link to={`/jogos/${a.slug}`} className="flex flex-1 items-center gap-4">
          <GameCover slug={a.slug} nome={a.nome} className="h-20 w-16 shrink-0 rounded" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-white">{a.nome}</span>
            <span className="text-sm text-slate-300">{t.biblioteca.status[a.status]}</span>
            {dataDoStatus(a, fmt).map((linha) => (
              <span key={linha} className="text-sm text-slate-400">
                {linha}
              </span>
            ))}
          </div>
        </Link>
        <div className="flex flex-col items-end gap-2">
          <PlayButton slug={a.slug} desativado={a.status !== "ativo"} />
          {podeRenovar && (
            <Button type="button" variant="outline" onClick={() => setRenovando((v) => !v)}>
              {renovando ? t.biblioteca.fecharRenovacao : t.biblioteca.renovar}
            </Button>
          )}
          {a.status === "expirado" && (
            <Link to={`/jogos/${a.slug}`} className="text-sm text-violet-300 underline hover:text-violet-200">
              {t.biblioteca.alugarDeNovo}
            </Link>
          )}
        </div>
      </div>
      {renovando && <Renovacao slug={a.slug} />}
    </li>
  );
}

/** Painel de renovação: o mesmo do detalhe do jogo, que já recebe o aluguel atual. */
function Renovacao({ slug }: { slug: string }) {
  const query = useQuery({ queryKey: [...LIBRARY_GAME_KEY, slug], queryFn: () => fetchGame(slug) });
  if (query.isError)
    return (
      <p role="alert" className="text-sm text-red-300">
        {errorMessage(query.error)}
      </p>
    );
  if (!query.data) return <Carregando />;
  return <RentPanel jogo={query.data} />;
}
