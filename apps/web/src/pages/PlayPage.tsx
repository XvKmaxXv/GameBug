import type { Library } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { ApiError } from "@/api/client";
import { fetchGame } from "@/catalog/api";
import { fetchLibrary, LIBRARY_KEY, play } from "@/commerce/api";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { FRAME_SHIFT } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { NotFoundPage } from "./NotFoundPage";

type Acesso = { estado: "pedindo" } | { estado: "ok" } | { estado: "recusado"; detail: string };

const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Slug que o iframe abre quando a variação está ligada: o jogo anterior da biblioteca (com volta). */
function slugDoFrame(lib: Library | undefined, slug: string): string {
  if (!lib) return slug;
  const todos = new Map<number, { slug: string; nome: string }>();
  for (const j of [...lib.comprados, ...lib.alugados, ...lib.do_plano.jogos]) {
    if (!todos.has(j.jogo_id)) todos.set(j.jogo_id, { slug: j.slug, nome: j.nome });
  }
  const ordem = [...todos.values()].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
  );
  const i = ordem.findIndex((j) => j.slug === slug);
  if (ordem.length < 2 || i < 0) return slug;
  return ordem[(i - 1 + ordem.length) % ordem.length]!.slug;
}

/** `/jogar/:slug`. Outro jogo pela URL monta a tela do zero: acesso, pontos e tempo não vêm do anterior. */
export function PlayPage() {
  const { slug = "" } = useParams();
  return <Jogo key={slug} slug={slug} />;
}

function Jogo({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const jogo = useQuery({ queryKey: ["jogar-jogo", slug], queryFn: () => fetchGame(slug), retry: false });
  // Sempre busca a biblioteca, com ou sem a variação, para a rede não denunciar nada.
  const biblioteca = useQuery({ queryKey: LIBRARY_KEY, queryFn: fetchLibrary });
  const deslocado = useVariant(FRAME_SHIFT);

  const [acesso, setAcesso] = useState<Acesso>({ estado: "pedindo" });
  const [pontos, setPontos] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const pedido = useRef<number | null>(null);

  const id = jogo.data?.id;
  useEffect(() => {
    // Uma chamada por abertura (o StrictMode remonta os efeitos, mas o ref sobrevive).
    if (id === undefined || pedido.current === id) return;
    pedido.current = id;
    play(id).then(
      () => setAcesso({ estado: "ok" }),
      (e: unknown) => setAcesso({ estado: "recusado", detail: errorMessage(e) }),
    );
  }, [id]);

  // O tempo de jogo conta a partir de quando o jogo abre (acesso liberado e iframe na tela).
  const jogando = acesso.estado === "ok" && !biblioteca.isPending;
  useEffect(() => {
    if (!jogando) return;
    const inicio = Date.now();
    setSegundos(0);
    const timer = setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [jogando]);

  useEffect(() => {
    function receber(ev: MessageEvent) {
      if (ev.origin !== window.location.origin) return;
      if (!frame.current || ev.source !== frame.current.contentWindow) return;
      const d = ev.data as { tipo?: unknown; pontos?: unknown } | null;
      if (d && d.tipo === "pontuacao" && typeof d.pontos === "number") setPontos(d.pontos);
    }
    window.addEventListener("message", receber);
    return () => window.removeEventListener("message", receber);
  }, []);

  if (jogo.isError) {
    return jogo.error instanceof ApiError && jogo.error.status === 404 ? (
      <NotFoundPage />
    ) : (
      <p role="alert" className="text-red-300">
        {t.jogar.erro}
      </p>
    );
  }
  if (!jogo.data) return <p className="text-slate-300">{t.jogar.carregando}</p>;

  const j = jogo.data;
  // O iframe só monta com a biblioteca resolvida (com ou sem a variação), para o src nunca mudar.
  const abrir = deslocado ? slugDoFrame(biblioteca.data, j.slug) : j.slug;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-white">{j.nome}</h1>
      {acesso.estado === "recusado" ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-red-300">
            {acesso.detail}
          </p>
          <Link
            to="/biblioteca"
            className="text-violet-300 underline underline-offset-4 hover:text-violet-200"
          >
            {t.jogar.voltar}
          </Link>
        </div>
      ) : acesso.estado === "pedindo" || biblioteca.isPending ? (
        <p className="text-slate-300">{t.jogar.carregando}</p>
      ) : (
        <>
          <p className="text-emerald-300">{t.jogar.jogandoAgora}</p>
          <p className="text-slate-300">{t.jogar.tempo(mmss(segundos))}</p>
          <iframe
            ref={frame}
            title={t.jogar.tituloIframe(j.nome)}
            src={`/player/index.html?jogo=${encodeURIComponent(abrir)}`}
            className="aspect-video w-full rounded-lg border border-slate-800 bg-slate-950"
          />
          <p className="text-slate-100">{t.jogar.pontuacao(pontos)}</p>
          <div>
            <Button type="button" onClick={() => void navigate("/biblioteca")}>
              {t.jogar.sair}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
