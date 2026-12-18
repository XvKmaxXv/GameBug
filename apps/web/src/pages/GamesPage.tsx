import { GENRE_IDS, PLATFORM_IDS, type GameSummary, type Option } from "@gamebug/shared";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fetchGames, fetchGenres, fetchPlatforms, gamesQueryString, type GamesParams } from "@/catalog/api";
import { GameCard } from "@/catalog/GameCard";
import { Slider } from "@/components/Slider";
import { Button } from "@/components/ui/button";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/pt-BR";

const TAMANHO = 12;
const PRECO_MAXIMO = 300;
const BUSCA_MAXIMO = 80;
const ESPERA_BUSCA_MS = 300;
const ORDENS = ["relevancia", "menor_preco", "maior_preco", "nota", "lancamento", "nome"] as const;
type Ordem = (typeof ORDENS)[number];
const PLANOS = ["basico", "premium"] as const;
type Plano = (typeof PLANOS)[number];

/** Filtros da tela como estão na URL (sem a página, que é da rolagem). */
interface Filtros {
  busca: string;
  genero: string[];
  plataforma: string;
  plano: Plano | "";
  preco_max: number | undefined;
  ordem: Ordem;
}

/**
 * Lê os filtros da URL. Valores que a API recusaria (gênero ou plataforma inexistente, preço fora de
 * 0 a 300, busca longa demais) são ignorados: a tela mostra a lista sem eles, em vez de um erro.
 */
function lerFiltros(sp: URLSearchParams): Filtros {
  const preco = sp.get("preco_max");
  const precoNum = preco === null || preco.trim() === "" ? undefined : Number(preco);
  const ordem = sp.get("ordem") ?? "relevancia";
  const plano = sp.get("plano") ?? "";
  const plataforma = sp.get("plataforma") ?? "";
  const busca = sp.get("busca") ?? "";
  return {
    busca: busca.length <= BUSCA_MAXIMO ? busca : "",
    genero: [...new Set(sp.getAll("genero"))].filter((g) => (GENRE_IDS as readonly string[]).includes(g)),
    plataforma: (PLATFORM_IDS as readonly string[]).includes(plataforma) ? plataforma : "",
    plano: (PLANOS as readonly string[]).includes(plano) ? (plano as Plano) : "",
    preco_max:
      precoNum !== undefined && Number.isFinite(precoNum) && precoNum >= 0 && precoNum <= PRECO_MAXIMO
        ? precoNum
        : undefined,
    ordem: (ORDENS as readonly string[]).includes(ordem) ? (ordem as Ordem) : "relevancia",
  };
}

function paraParams(f: Filtros): GamesParams {
  return {
    ...(f.busca ? { busca: f.busca } : {}),
    ...(f.genero.length ? { genero: f.genero } : {}),
    ...(f.plataforma ? { plataforma: f.plataforma } : {}),
    ...(f.plano ? { plano: f.plano } : {}),
    ...(f.preco_max !== undefined ? { preco_max: f.preco_max } : {}),
    ordem: f.ordem,
  };
}

interface Lista {
  itens: GameSummary[];
  /** Última página carregada com sucesso (0 = nenhuma). */
  pagina: number;
  total: number | null;
  fim: boolean;
  carregando: boolean;
  /** Página cuja carga falhou; "Tentar novamente" refaz só ela. */
  erroNaPagina: number | null;
}

const LISTA_VAZIA: Lista = {
  itens: [],
  pagina: 0,
  total: null,
  fim: false,
  carregando: false,
  erroNaPagina: null,
};

/** Carrega as páginas da listagem para os filtros dados, uma de cada vez. */
function useListaDeJogos(params: GamesParams) {
  const chave = gamesQueryString(params);
  const [lista, setLista] = useState<Lista>(LISTA_VAZIA);
  const estado = useRef(lista);
  estado.current = lista;
  // Cada troca de filtros abre uma "geração"; respostas de gerações antigas são descartadas.
  const geracao = useRef(0);
  const ocupado = useRef(false);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const carregar = useCallback((pagina: number) => {
    if (ocupado.current) return;
    ocupado.current = true;
    const minha = geracao.current;
    setLista((l) => ({ ...l, carregando: true, erroNaPagina: null }));
    fetchGames({ ...paramsRef.current, pagina, tamanho: TAMANHO }).then(
      (res) => {
        if (minha !== geracao.current) return;
        ocupado.current = false;
        setLista((l) => ({
          itens: [...l.itens, ...res.itens],
          pagina,
          total: res.total,
          fim: res.itens.length < TAMANHO,
          carregando: false,
          erroNaPagina: null,
        }));
      },
      () => {
        if (minha !== geracao.current) return;
        ocupado.current = false;
        setLista((l) => ({ ...l, carregando: false, erroNaPagina: pagina }));
      },
    );
  }, []);

  useEffect(() => {
    geracao.current++;
    ocupado.current = false;
    setLista(LISTA_VAZIA);
    carregar(1);
  }, [chave, carregar]);

  /** Próxima página, se houver e se nada estiver carregando ou com erro. */
  const carregarMais = useCallback(() => {
    const l = estado.current;
    if (l.fim || l.erroNaPagina !== null || l.pagina === 0) return;
    carregar(l.pagina + 1);
  }, [carregar]);

  const tentarNovamente = useCallback(() => {
    const p = estado.current.erroNaPagina;
    if (p !== null) carregar(p);
  }, [carregar]);

  return { lista, carregarMais, tentarNovamente };
}

/**
 * Avisa quando o elemento está na tela (rolagem infinita). O IntersectionObserver só avisa quando a
 * visibilidade muda; numa tela alta a sentinela continua visível depois de cada página. Por isso o
 * observador é refeito a cada mudança de `estado`: ao observar de novo, ele avisa se ela ainda aparece.
 */
function useSentinela(onVisivel: () => void, estado: string) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisivel);
  cb.current = onVisivel;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) cb.current();
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [estado]);
  return ref;
}

function useOpcoes(carregar: () => Promise<Option[]>) {
  const [opcoes, setOpcoes] = useState<Option[]>([]);
  useEffect(() => {
    let vivo = true;
    carregar().then(
      (o) => vivo && setOpcoes(o),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [carregar]);
  return opcoes;
}

interface PainelProps {
  filtros: Filtros;
  generos: Option[];
  plataformas: Option[];
  alterar: (mudanca: Partial<Filtros>) => void;
  limpar: () => void;
}

function PainelDeFiltros({ filtros, generos, plataformas, alterar, limpar }: PainelProps) {
  const [preco, setPreco] = useState(filtros.preco_max ?? PRECO_MAXIMO);
  useEffect(() => setPreco(filtros.preco_max ?? PRECO_MAXIMO), [filtros.preco_max]);

  const alternarGenero = (id: string) =>
    alterar({
      genero: filtros.genero.includes(id) ? filtros.genero.filter((g) => g !== id) : [...filtros.genero, id],
    });

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-white">{t.jogos.genero}</legend>
        {generos.map((g) => (
          <label key={g.id} className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              data-testid={`jogos-genero-${g.id}`}
              checked={filtros.genero.includes(g.id)}
              onChange={() => alternarGenero(g.id)}
              className="h-4 w-4 accent-violet-500"
            />
            {g.nome}
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-2 text-sm font-semibold text-white">
        {t.jogos.plataforma}
        <select
          data-testid="jogos-plataforma"
          value={filtros.plataforma}
          onChange={(e) => alterar({ plataforma: e.target.value })}
          className="h-10 rounded-md border border-slate-700 bg-slate-900 px-3 font-normal text-slate-100"
        >
          <option value="">{t.jogos.todasPlataformas}</option>
          {plataformas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>

      <div role="radiogroup" aria-label={t.jogos.plano} className="flex flex-col gap-2">
        <span aria-hidden="true" className="mb-1 text-sm font-semibold text-white">
          {t.jogos.plano}
        </span>
        {(["", ...PLANOS] as const).map((p) => (
          <label key={p || "todos"} className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="radio"
              name="jogos-plano"
              checked={filtros.plano === p}
              onChange={() => alterar({ plano: p })}
              className="h-4 w-4 accent-violet-500"
            />
            {p === "" ? t.jogos.todosPlanos : t.detalhe.planoNome[p]}
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <span className="text-sm font-semibold text-white">{t.jogos.precoAteValor(preco)}</span>
        <Slider
          value={preco}
          min={0}
          max={PRECO_MAXIMO}
          step={10}
          label={t.jogos.precoAte}
          valueText={t.jogos.precoValor}
          testId="jogos-preco"
          onValueChange={setPreco}
          onValueCommit={(v) => alterar({ preco_max: v === PRECO_MAXIMO ? undefined : v })}
        />
      </div>

      <Button type="button" variant="outline" data-testid="jogos-limpar" onClick={limpar}>
        {t.jogos.limpar}
      </Button>
    </div>
  );
}

const FOCAVEIS =
  "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

/** Painel lateral dos filtros no celular. */
function PainelLateral({
  aberto,
  fechar,
  children,
}: {
  aberto: boolean;
  fechar: () => void;
  children: ReactNode;
}) {
  const fecharRef = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  // Modal: o foco entra no "Fechar", fica preso no painel (Tab e Shift+Tab dão a volta), Esc fecha e
  // o foco volta ao elemento que abriu.
  useEffect(() => {
    if (!aberto) return;
    const origem = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    fecharRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        fechar();
        return;
      }
      const painel = caixa.current;
      if (e.key !== "Tab" || !painel) return;
      const itens = Array.from(painel.querySelectorAll<HTMLElement>(FOCAVEIS));
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (!primeiro || !ultimo) return;
      const atual = document.activeElement;
      const dentro = painel.contains(atual);
      if (e.shiftKey && (atual === primeiro || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (atual === ultimo || !dentro)) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      origem?.focus();
    };
  }, [aberto, fechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-40 flex">
      <div aria-hidden="true" className="flex-1 bg-black/60" onClick={fechar} />
      <div
        ref={caixa}
        role="dialog"
        aria-modal="true"
        aria-labelledby="painel-filtros-titulo"
        className="flex h-full w-80 max-w-[85vw] flex-col gap-4 overflow-y-auto border-l border-slate-800 bg-slate-950 p-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="painel-filtros-titulo" className="text-lg font-semibold text-white">
            {t.jogos.filtros}
          </h2>
          <Button ref={fecharRef} type="button" variant="ghost" onClick={fechar}>
            {t.jogos.fechar}
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function GamesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filtros = useMemo(() => lerFiltros(searchParams), [searchParams]);
  const params = useMemo(() => paraParams(filtros), [filtros]);
  const { lista, carregarMais, tentarNovamente } = useListaDeJogos(params);
  const sentinela = useSentinela(
    carregarMais,
    `${lista.pagina}|${lista.carregando}|${lista.erroNaPagina}|${lista.fim}`,
  );
  const generos = useOpcoes(fetchGenres);
  const plataformas = useOpcoes(fetchPlatforms);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [painelAberto, setPainelAberto] = useState(false);
  const fecharPainel = useCallback(() => setPainelAberto(false), []);

  const escrever = useCallback(
    (f: Filtros, replace = false) => setSearchParams(gamesQueryString(paraParams(f)), { replace }),
    [setSearchParams],
  );
  const alterar = (mudanca: Partial<Filtros>) => escrever({ ...filtros, ...mudanca });
  // Busca: o texto é local e vai para a URL 300 ms depois de parar de digitar.
  const [texto, setTexto] = useState(filtros.busca);
  const filtrosRef = useRef(filtros);
  filtrosRef.current = filtros;
  useEffect(() => {
    setTexto((atual) => (atual.trim() === filtros.busca ? atual : filtros.busca));
  }, [filtros.busca]);
  useEffect(() => {
    const busca = texto.trim();
    if (busca === filtrosRef.current.busca) return;
    const id = setTimeout(() => escrever({ ...filtrosRef.current, busca }, true), ESPERA_BUSCA_MS);
    return () => clearTimeout(id);
  }, [texto, escrever]);

  const limpar = () => {
    setTexto("");
    setSearchParams("");
  };

  const painel = (
    <PainelDeFiltros
      filtros={filtros}
      generos={generos}
      plataformas={plataformas}
      alterar={alterar}
      limpar={limpar}
    />
  );
  const vazio = lista.fim && lista.itens.length === 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.jogos.titulo}</h1>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm text-slate-300">
          {t.jogos.busca}
          <input
            type="search"
            data-testid="jogos-busca"
            value={texto}
            maxLength={BUSCA_MAXIMO}
            placeholder={t.jogos.buscaPlaceholder}
            onChange={(e) => setTexto(e.target.value)}
            className="h-10 rounded-md border border-slate-700 bg-slate-900 px-3 text-slate-100 placeholder:text-slate-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate-300">
          {t.jogos.ordem}
          <select
            data-testid="jogos-ordem"
            value={filtros.ordem}
            onChange={(e) => alterar({ ordem: e.target.value as Ordem })}
            className="h-10 rounded-md border border-slate-700 bg-slate-900 px-3 text-slate-100"
          >
            {ORDENS.map((o) => (
              <option key={o} value={o}>
                {t.jogos.ordens[o]}
              </option>
            ))}
          </select>
        </label>
        {isMobile && (
          <Button
            type="button"
            variant="outline"
            data-testid="jogos-filtros-abrir"
            aria-expanded={painelAberto}
            onClick={() => setPainelAberto(true)}
          >
            {t.jogos.filtros}
          </Button>
        )}
      </div>

      <div className="flex gap-8">
        {!isMobile && (
          <aside aria-label={t.jogos.filtros} className="w-60 shrink-0">
            {painel}
          </aside>
        )}

        <section className="flex min-w-0 flex-1 flex-col gap-4" aria-label={t.jogos.titulo}>
          {lista.total !== null && (
            <p data-testid="jogos-contador" role="status" className="text-sm text-slate-300">
              {t.jogos.contador(lista.total)}
            </p>
          )}

          {vazio ? (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-slate-800 p-6">
              <p className="text-lg font-semibold text-white">{t.jogos.nenhum}</p>
              <Button type="button" onClick={limpar}>
                {t.jogos.limpar}
              </Button>
            </div>
          ) : (
            <ul data-testid="jogos-lista" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {lista.itens.map((j) => (
                <li key={j.id}>
                  <GameCard jogo={j} testIds />
                </li>
              ))}
            </ul>
          )}

          {lista.carregando && <p className="text-sm text-slate-400">{t.jogos.carregando}</p>}

          {lista.erroNaPagina !== null && (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-lg border border-rose-800 p-4"
            >
              <p data-testid="jogos-erro" className="text-sm text-rose-200">
                {t.jogos.erro}
              </p>
              <Button
                type="button"
                variant="outline"
                data-testid="jogos-tentar-novamente"
                onClick={tentarNovamente}
              >
                {t.jogos.tentarNovamente}
              </Button>
            </div>
          )}

          {lista.fim && !vazio && (
            <p data-testid="jogos-fim" className="text-center text-sm text-slate-400">
              {t.jogos.fim}
            </p>
          )}

          <div ref={sentinela} aria-hidden="true" className="h-1" />
        </section>
      </div>

      {isMobile && (
        <PainelLateral aberto={painelAberto} fechar={fecharPainel}>
          {painel}
        </PainelLateral>
      )}
    </div>
  );
}
