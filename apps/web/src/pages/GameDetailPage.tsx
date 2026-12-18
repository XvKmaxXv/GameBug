import type { Cart, GameDetail, MeResponse, Review } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { apiFetch, ApiError, NetworkError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { fetchGame, fetchReviews, postReview } from "@/catalog/api";
import { useCoverSlug } from "@/catalog/GameCard";
import { formatBRL, Price } from "@/catalog/Price";
import { Stars } from "@/catalog/Stars";
import { PlayButton } from "@/commerce/PlayButton";
import { CART_KEY } from "@/commerce/api";
import { RentPanel } from "@/commerce/RentPanel";
import { useCart } from "@/commerce/useCart";
import { Gallery } from "@/components/Gallery";
import { inputClass } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { SlowHint } from "@/incidents/SlowHint";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { WishlistButton } from "@/wishlist/WishlistButton";
import { cn } from "@/lib/utils";

const DIA_MS = 24 * 60 * 60 * 1000;
const MAX_COMENTARIO = 500;

/** Datas do catálogo são dias de calendário: mostradas em UTC para não mudar com o fuso. */
const formatarData = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });

type Carga =
  { estado: "carregando" } | { estado: "ok"; jogo: GameDetail } | { estado: "404" } | { estado: "erro" };

/** O jogo e, com login, a hora do relógio de teste (para "Promoção termina em N dias"). */
function useJogo(slug: string, logado: boolean) {
  const [carga, setCarga] = useState<Carga>({ estado: "carregando" });
  const [agora, setAgora] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    // Releitura do mesmo jogo (aberto pelo slug ou pelo id) mantém a tela; só outro jogo mostra "Carregando".
    setCarga((c) =>
      c.estado === "ok" && (c.jogo.slug === slug || String(c.jogo.id) === slug)
        ? c
        : { estado: "carregando" },
    );
    fetchGame(slug).then(
      (jogo) => vivo && setCarga({ estado: "ok", jogo }),
      (e: unknown) =>
        vivo && setCarga({ estado: e instanceof ApiError && e.status === 404 ? "404" : "erro" }),
    );
    if (logado) {
      apiFetch<MeResponse>("/auth/me").then(
        (me) => vivo && setAgora(me.sessao.agora),
        () => undefined,
      );
    } else {
      setAgora(null);
    }
    return () => {
      vivo = false;
    };
  }, [slug, logado, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return { carga, agora, recarregar };
}

interface ListaAvaliacoes {
  itens: Review[];
  pagina: number;
  totalPaginas: number;
  carregando: boolean;
  erro: boolean;
}

/** Avaliações, 5 por página, da mais recente para a mais antiga. */
function useAvaliacoes(slug: string) {
  const [lista, setLista] = useState<ListaAvaliacoes>({
    itens: [],
    pagina: 0,
    totalPaginas: 0,
    carregando: true,
    erro: false,
  });
  const geracao = useRef(0);

  const carregar = useCallback(
    (pagina: number) => {
      if (pagina === 1) geracao.current++;
      const minha = geracao.current;
      setLista((l) => ({ ...l, carregando: true, erro: false }));
      fetchReviews(slug, pagina).then(
        (res) => {
          if (minha !== geracao.current) return;
          setLista((l) => ({
            itens: pagina === 1 ? res.itens : [...l.itens, ...res.itens],
            pagina,
            totalPaginas: res.total_paginas,
            carregando: false,
            erro: false,
          }));
        },
        () => minha === geracao.current && setLista((l) => ({ ...l, carregando: false, erro: true })),
      );
    },
    [slug],
  );

  useEffect(() => {
    setLista({ itens: [], pagina: 0, totalPaginas: 0, carregando: true, erro: false });
    carregar(1);
  }, [carregar]);

  return {
    lista,
    verMais: () => carregar(lista.pagina + 1),
    tentarNovamente: () => carregar(lista.pagina + 1),
    recarregar: () => carregar(1),
  };
}

function EsqueletoAvaliacoes() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{t.avaliacoes.carregando}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-800/60" />
      ))}
    </div>
  );
}

function ItemAvaliacao({ r }: { r: Review }) {
  return (
    <article className="flex flex-col gap-1 rounded-lg border border-slate-800 p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-white">
          {r.autor}
          {r.da_sessao && (
            <span className="ml-2 text-xs font-normal text-violet-300">{t.avaliacoes.suaAvaliacao}</span>
          )}
        </span>
        <time dateTime={r.data} className="text-xs text-slate-400">
          {formatarData(r.data)}
        </time>
      </header>
      <p role="img" className="text-sm text-amber-400" aria-label={t.avaliacoes.notaDe(r.nota)}>
        <span aria-hidden="true">{"★".repeat(r.nota)}</span>
        <span aria-hidden="true" className="text-slate-600">
          {"★".repeat(5 - r.nota)}
        </span>
      </p>
      <p className="whitespace-pre-line break-words text-sm text-slate-200">{r.comentario}</p>
    </article>
  );
}

const formSchema = z.object({
  // O radio vem como texto ("" ou null sem escolha, que viram 0 e caem no mínimo).
  nota: z
    .string()
    .nullable()
    .transform(Number)
    .pipe(z.number().int(t.avaliacoes.erroNota).min(1, t.avaliacoes.erroNota).max(5, t.avaliacoes.erroNota)),
  comentario: z
    .string()
    .trim()
    .min(1, t.avaliacoes.erroComentarioVazio)
    .max(MAX_COMENTARIO, t.avaliacoes.erroComentarioLongo),
});
type FormEntrada = z.input<typeof formSchema>;
type FormSaida = z.infer<typeof formSchema>;

/** A sessão já tem avaliação deste jogo? Procura página a página; sem resposta, considera que não. */
async function jaAvaliou(slug: string): Promise<boolean> {
  for (let n = 1; ; n++) {
    const pagina = await fetchReviews(slug, n).catch(() => null);
    if (!pagina) return false;
    if (pagina.itens.some((r) => r.da_sessao)) return true;
    if (n >= pagina.total_paginas) return false;
  }
}

function FormularioAvaliacao({ slug, onEnviada }: { slug: string; onEnviada: () => void }) {
  const retry = useRetry();
  const [erro, setErro] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormEntrada, unknown, FormSaida>({
    resolver: zodResolver(formSchema),
    defaultValues: { nota: "", comentario: "" },
  });
  // Conta como o servidor: sem os espaços das pontas, em unidades UTF-16 (um emoji vale 2).
  const tamanhoComentario = watch("comentario").trim().length;

  const enviar = async (dados: FormSaida): Promise<void> => {
    setErro(null);
    setEnviada(false);
    retry.limpar();
    try {
      await postReview(slug, dados);
      reset();
      setEnviada(true);
      onEnviada();
    } catch (e) {
      setErro(
        e instanceof ApiError
          ? e.problem.detail || e.message
          : e instanceof NetworkError
            ? t.conexao.semResposta
            : t.avaliacoes.erroEnvio,
      );
      retry.falhou(e, async () => {
        // Relidas as avaliações (todas as páginas): se a desta sessão já está lá, o envio valeu e não é repetido.
        if (await jaAvaliou(slug)) {
          reset();
          setErro(null);
          setEnviada(true);
          onEnviada();
        } else await enviar(dados);
      });
    }
  };

  return (
    <form
      aria-label={t.avaliacoes.formulario}
      noValidate
      onSubmit={(e) => void handleSubmit(enviar)(e)}
      className="flex flex-col gap-4 rounded-lg border border-slate-800 p-4"
    >
      <h3 className="font-semibold text-white">{t.avaliacoes.formulario}</h3>
      <fieldset aria-describedby={errors.nota ? "avaliacao-nota-erro" : undefined}>
        <legend className="mb-2 text-sm font-medium">{t.avaliacoes.suaNota}</legend>
        <div role="radiogroup" aria-label={t.avaliacoes.suaNota} className="flex flex-wrap gap-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex items-center gap-1 text-sm text-slate-200">
              <input type="radio" value={String(n)} className="accent-violet-500" {...register("nota")} />
              <span aria-hidden="true" className="text-amber-400">
                {"★".repeat(n)}
              </span>
              <span className="sr-only">{t.avaliacoes.estrelas(n)}</span>
            </label>
          ))}
        </div>
        {errors.nota && (
          <p id="avaliacao-nota-erro" className="mt-1 text-sm text-red-300">
            {errors.nota.message}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="avaliacao-comentario" className="text-sm font-medium">
          {t.avaliacoes.comentario}
        </label>
        <textarea
          id="avaliacao-comentario"
          rows={4}
          aria-invalid={errors.comentario ? true : undefined}
          aria-describedby={cn("avaliacao-contador", errors.comentario && "avaliacao-comentario-erro")}
          className={inputClass}
          {...register("comentario")}
        />
        <p
          id="avaliacao-contador"
          className={cn(
            "text-right text-xs",
            tamanhoComentario > MAX_COMENTARIO ? "text-red-300" : "text-slate-400",
          )}
        >
          {t.avaliacoes.contador(tamanhoComentario)}
        </p>
        {errors.comentario && (
          <p id="avaliacao-comentario-erro" className="text-sm text-red-300">
            {errors.comentario.message}
          </p>
        )}
      </div>

      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {erro && <RetryButton retry={retry} disabled={isSubmitting} />}
      {enviada && (
        <p role="status" className="text-sm text-emerald-300">
          {t.avaliacoes.enviada}
        </p>
      )}

      <Button type="submit" disabled={isSubmitting} className="self-start">
        {isSubmitting ? t.avaliacoes.enviando : t.avaliacoes.enviar}
      </Button>
    </form>
  );
}

function SecaoAvaliacoes({
  slug,
  logado,
  onEnviada,
}: {
  slug: string;
  logado: boolean;
  onEnviada: () => void;
}) {
  const { lista, verMais, tentarNovamente, recarregar } = useAvaliacoes(slug);
  const primeiraCarga = lista.carregando && lista.pagina === 0;
  const temMais = !lista.carregando && !lista.erro && lista.pagina < lista.totalPaginas;

  return (
    <section aria-label={t.avaliacoes.titulo} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-white">{t.avaliacoes.titulo}</h2>

      {logado ? (
        <FormularioAvaliacao
          slug={slug}
          onEnviada={() => {
            recarregar();
            onEnviada();
          }}
        />
      ) : (
        <p className="text-sm text-slate-300">
          <Link
            to={`/login?volta=${encodeURIComponent(`/jogos/${slug}`)}`}
            className="font-medium text-violet-300 underline hover:text-violet-200"
          >
            {t.avaliacoes.entrar}
          </Link>
        </p>
      )}

      {primeiraCarga ? (
        <EsqueletoAvaliacoes />
      ) : (
        <>
          {lista.itens.length === 0 && !lista.erro && (
            <p className="text-sm text-slate-400">{t.avaliacoes.nenhuma}</p>
          )}
          <div className="flex flex-col gap-3">
            {lista.itens.map((r) => (
              <ItemAvaliacao key={r.id} r={r} />
            ))}
          </div>
          {lista.carregando && <p className="text-sm text-slate-400">{t.avaliacoes.carregando}</p>}
        </>
      )}

      {lista.erro && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-red-300">{t.avaliacoes.erro}</p>
          <Button type="button" variant="outline" onClick={tentarNovamente}>
            {t.avaliacoes.tentarNovamente}
          </Button>
        </div>
      )}

      {temMais && (
        <Button type="button" variant="outline" onClick={verMais} className="self-start">
          {t.avaliacoes.verMais}
        </Button>
      )}
    </section>
  );
}

/**
 * Botão de quem ainda não está logado: leva ao login e volta ao jogo. Enquanto a sessão carrega, fica
 * inativo (ainda não se sabe se a pessoa está logada).
 */
function BotaoParaLogin({
  jogo,
  rotulo,
  sessaoCarregando,
}: {
  jogo: GameDetail;
  rotulo: string;
  sessaoCarregando: boolean;
}) {
  const navigate = useNavigate();
  return (
    <Button
      type="button"
      aria-disabled={sessaoCarregando || undefined}
      className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
      onClick={() => {
        if (!sessaoCarregando) void navigate(`/login?volta=${encodeURIComponent(`/jogos/${jogo.slug}`)}`);
      }}
    >
      {rotulo}
    </Button>
  );
}

/**
 * "Comprar": adiciona ao carrinho e avisa; vira "No carrinho" ou "Na sua biblioteca" quando for o caso.
 * Fica inativo até o carrinho carregar, para não adicionar um jogo que já está nele.
 */
function BotaoComprar({
  jogo,
  logado,
  sessaoCarregando,
}: {
  jogo: GameDetail;
  logado: boolean;
  sessaoCarregando: boolean;
}) {
  const carrinho = useCart();
  const client = useQueryClient();
  const retry = useRetry();
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => setAviso(null), [jogo.slug]);

  if (!logado) {
    return <BotaoParaLogin jogo={jogo} rotulo={t.detalhe.comprar} sessaoCarregando={sessaoCarregando} />;
  }

  const noCarrinho = carrinho.data?.itens.some((i) => i.jogo_id === jogo.id) ?? false;
  const comprar = async (): Promise<void> => {
    setEnviando(true);
    setAviso(null);
    retry.limpar();
    try {
      await carrinho.adicionar(jogo.id);
      setAviso({ ok: true, texto: t.detalhe.adicionado });
    } catch (e) {
      setAviso({ ok: false, texto: errorMessage(e) });
      // Relido o carrinho, o jogo que já entrou não é adicionado de novo.
      retry.falhou(e, async () => {
        const atual = client.getQueryData<Cart>(CART_KEY);
        if (atual?.itens.some((i) => i.jogo_id === jogo.id))
          setAviso({ ok: true, texto: t.detalhe.adicionado });
        else await comprar();
      });
    } finally {
      setEnviando(false);
    }
  };

  // aria-disabled (e não disabled) mantém o foco no botão quando ele muda de texto.
  const rotulo = jogo.na_biblioteca
    ? t.detalhe.naBiblioteca
    : noCarrinho
      ? t.detalhe.noCarrinho
      : enviando
        ? t.detalhe.adicionando
        : t.detalhe.comprar;
  const inativo = jogo.na_biblioteca || noCarrinho || enviando || carrinho.isPending;
  const botao: ReactNode = (
    <Button
      type="button"
      aria-disabled={inativo || undefined}
      className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
      onClick={() => {
        if (!inativo) void comprar();
      }}
    >
      {rotulo}
    </Button>
  );

  return (
    <>
      {botao}
      {aviso?.ok && (
        <p role="status" className="flex items-center gap-2 text-sm text-emerald-300">
          {aviso.texto}
          <Link to="/carrinho" className="font-medium text-violet-300 underline hover:text-violet-200">
            {t.detalhe.verCarrinho}
          </Link>
        </p>
      )}
      {aviso && !aviso.ok && (
        <p role="alert" className="text-sm text-red-300">
          {aviso.texto}
        </p>
      )}
      {aviso && !aviso.ok && !inativo && <RetryButton retry={retry} />}
      <SlowHint ativo={enviando} />
    </>
  );
}

/** "Alugar": abre o painel; fica desativado se o jogo é comprado ou está no carrinho (como compra ou como aluguel). */
function BotaoAlugar({
  jogo,
  logado,
  sessaoCarregando,
  aberto,
  onAlternar,
}: {
  jogo: GameDetail;
  logado: boolean;
  sessaoCarregando: boolean;
  aberto: boolean;
  onAlternar: () => void;
}) {
  const carrinho = useCart();
  const dica = useId();

  if (!logado) {
    return <BotaoParaLogin jogo={jogo} rotulo={t.detalhe.alugar} sessaoCarregando={sessaoCarregando} />;
  }

  const item = carrinho.data?.itens.find((i) => i.jogo_id === jogo.id);
  const comoCompra = item?.tipo === "compra";
  const comoAluguel = item?.tipo === "aluguel";
  const incluso = jogo.incluso_na_assinatura;
  const inativo = jogo.na_biblioteca || comoCompra || comoAluguel || incluso || carrinho.isPending;

  return (
    <>
      <Button
        type="button"
        aria-disabled={inativo || undefined}
        aria-expanded={inativo ? undefined : aberto}
        aria-describedby={comoCompra || incluso ? dica : undefined}
        className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
        onClick={() => {
          if (!inativo) onAlternar();
        }}
      >
        {comoAluguel ? t.detalhe.noCarrinho : t.detalhe.alugar}
      </Button>
      {(comoCompra || incluso) && (
        <p id={dica} className="self-center text-sm text-slate-300">
          {incluso ? t.detalhe.alugarInclusoDica : t.aluguel.dicaCompra}
        </p>
      )}
    </>
  );
}

function Detalhe({
  jogo,
  agora,
  onAvaliado,
}: {
  jogo: GameDetail;
  agora: string | null;
  onAvaliado: () => void;
}) {
  const { status } = useAuth();
  const logado = status === "logado";
  const sessaoCarregando = status === "carregando";
  const capa = useCoverSlug(jogo.slug);
  const diasRestantes =
    logado && jogo.promocao_termina_em && agora
      ? Math.max(1, Math.ceil((Date.parse(jogo.promocao_termina_em) - Date.parse(agora)) / DIA_MS))
      : null;
  const [painel, setPainel] = useState(false);
  // O jogo que entra no carrinho como compra não pode mais ser alugado: o painel "Alugar" fecha.
  const carrinho = useCart();
  const comoCompra =
    logado && (carrinho.data?.itens.some((i) => i.jogo_id === jogo.id && i.tipo === "compra") ?? false);
  useEffect(() => {
    if (comoCompra) setPainel(false);
  }, [comoCompra]);
  const planos = jogo.planos.map((p) => t.detalhe.planoNome[p]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8">
      <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Gallery slug={jogo.slug} slugCapa={capa} nome={jogo.nome} />

        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-white">{jogo.nome}</h1>
            <span
              role="img"
              aria-label={t.detalhe.classificacao(jogo.classificacao)}
              className="rounded border border-slate-500 px-2 py-0.5 text-sm font-bold text-white"
            >
              {jogo.classificacao === "L" ? t.detalhe.livre : jogo.classificacao}
            </span>
          </div>
          <Stars nota={jogo.nota} />
          <p className="text-slate-200">{jogo.descricao}</p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-slate-400">{t.detalhe.generos}</dt>
            <dd className="flex flex-wrap gap-2">
              {jogo.generos.map((g) => (
                <span key={g.id} className="rounded bg-slate-800 px-2 py-0.5 text-slate-100">
                  {g.nome}
                </span>
              ))}
            </dd>
            <dt className="text-slate-400">{t.detalhe.plataformas}</dt>
            <dd className="flex flex-wrap gap-2">
              {jogo.plataformas.map((p) => (
                <span key={p.id} className="rounded bg-slate-800 px-2 py-0.5 text-slate-100">
                  {p.nome}
                </span>
              ))}
            </dd>
            <dt className="text-slate-400">{t.detalhe.lancamento}</dt>
            <dd className="text-slate-100">{formatarData(jogo.lancamento)}</dd>
          </dl>

          <div className="flex flex-col gap-2 rounded-lg border border-slate-800 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Price
                preco={jogo.preco}
                promocional={jogo.preco_promocional}
                emPromocao={jogo.em_promocao}
                variacao={false}
                className="text-2xl"
              />
              {jogo.em_promocao && diasRestantes === null && (
                <span className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">
                  {t.catalogo.emPromocao}
                </span>
              )}
            </div>
            {diasRestantes !== null && (
              <p className="text-sm text-rose-300">{t.detalhe.terminaEm(diasRestantes)}</p>
            )}

            <div className="flex flex-col gap-1 text-sm">
              <span className="text-slate-400">{t.detalhe.aluguel}</span>
              <ul className="flex flex-wrap gap-4 text-slate-100">
                <li>
                  {t.detalhe.dias(3)}: {formatBRL(jogo.aluguel.dias_3)}
                </li>
                <li>
                  {t.detalhe.dias(7)}: {formatBRL(jogo.aluguel.dias_7)}
                </li>
                <li>
                  {t.detalhe.dias(14)}: {formatBRL(jogo.aluguel.dias_14)}
                </li>
              </ul>
            </div>
            {planos.length > 0 && (
              <p className="text-sm text-emerald-300">
                <Link to="/assinatura" className="underline hover:text-emerald-200">
                  {t.detalhe.planos(planos)}
                </Link>
              </p>
            )}
            {logado && jogo.incluso_na_assinatura && <PlayButton slug={jogo.slug} className="items-start" />}

            <div className="mt-2 flex flex-wrap gap-3">
              {logado && jogo.incluso_na_assinatura && (
                <span className="self-center rounded bg-emerald-700 px-2 py-0.5 text-xs font-semibold text-white">
                  {t.detalhe.inclusoNaAssinatura}
                </span>
              )}
              <BotaoComprar jogo={jogo} logado={logado} sessaoCarregando={sessaoCarregando} />
              <WishlistButton jogo={jogo} />
              <BotaoAlugar
                jogo={jogo}
                logado={logado}
                sessaoCarregando={sessaoCarregando}
                aberto={painel}
                onAlternar={() => setPainel((p) => !p)}
              />
            </div>
            {logado && painel && !comoCompra && !jogo.na_biblioteca && (
              <div className="mt-2 border-t border-slate-800 pt-4">
                <RentPanel jogo={jogo} />
              </div>
            )}
          </div>
        </div>
      </div>

      <SecaoAvaliacoes slug={jogo.slug} logado={logado} onEnviada={onAvaliado} />
    </div>
  );
}

export function GameDetailPage() {
  const { slug = "" } = useParams();
  const { status } = useAuth();
  const { carga, agora, recarregar } = useJogo(slug, status === "logado");

  if (carga.estado === "carregando") {
    return (
      <p role="status" className="mx-auto max-w-6xl px-4 py-8 text-slate-400">
        {t.auth.carregando}
      </p>
    );
  }
  if (carga.estado === "404") {
    return (
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-8">
        <h1 className="text-2xl font-bold text-white">{t.detalhe.naoEncontrado}</h1>
        <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
          {t.detalhe.verTodos}
        </Link>
      </div>
    );
  }
  if (carga.estado === "erro") {
    return (
      <div role="alert" className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-8">
        <p className="text-red-300">{t.detalhe.erro}</p>
        <Button type="button" variant="outline" onClick={recarregar}>
          {t.detalhe.tentarNovamente}
        </Button>
      </div>
    );
  }
  return <Detalhe jogo={carga.jogo} agora={agora} onAvaliado={recarregar} />;
}
