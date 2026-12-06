import { addDays, brasiliaDay, formatDayBr, type Rental } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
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

export function LibraryPage() {
  const [aba, setAba] = useState<Aba>("comprados");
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
      <div role="tablist" aria-label={t.biblioteca.abas} className="flex gap-2 border-b border-slate-800">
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
            (id === "comprados" ? <Comprados /> : id === "alugados" ? <Alugados /> : <DoPlano />)}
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

function Comprados() {
  const { status } = useAuth();
  const query = useQuery({ queryKey: LIBRARY_KEY, queryFn: fetchLibrary, enabled: status === "logado" });
  const comprados = query.data?.comprados;

  if (!comprados) {
    return query.isError ? <Erro onRetry={() => void query.refetch()} /> : <Carregando />;
  }
  if (comprados.length === 0) return <Vazia texto={t.biblioteca.vazia} />;
  return (
    <ul className="flex flex-col gap-3">
      {comprados.map((item) => (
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
          <PlayButton jogoId={item.jogo_id} nome={item.nome} />
        </li>
      ))}
    </ul>
  );
}

function DoPlano() {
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
  return (
    <div className="flex flex-col gap-3">
      {pendente && (
        <p role="alert" className="rounded-md border border-amber-500 p-3 text-sm text-amber-200">
          {a?.pendente_desde
            ? t.assinatura.avisoPendente(a.motivo_recusa ?? "", formatDayBr(addDays(a.pendente_desde, 6)))
            : t.biblioteca.pendente}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {doPlano.jogos.map((item) => (
          <li key={item.jogo_id} className="flex items-center gap-3 rounded-lg border border-slate-800 p-3">
            <Link to={`/jogos/${item.slug}`} className="flex flex-1 items-center gap-4">
              <GameCover slug={item.slug} nome={item.nome} className="h-20 w-16 shrink-0 rounded" />
              <span className="font-semibold text-white">{item.nome}</span>
            </Link>
            <PlayButton jogoId={item.jogo_id} nome={item.nome} desativado={!doPlano.acesso} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Alugados() {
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
  return (
    <ul className="flex flex-col gap-3">
      {alugados.map((a) => (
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
          <PlayButton jogoId={a.jogo_id} nome={a.nome} desativado={a.status !== "ativo"} />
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
