import type { GameDetail } from "@gamebug/shared";
import { useEffect, useState } from "react";
import { fetchGame } from "@/catalog/api";
import { GameCover } from "@/catalog/cover";
import { t } from "@/i18n/pt-BR";

const META = 10;

type Carga = { estado: "carregando" } | { estado: "ok"; jogo: GameDetail } | { estado: "404" };

/** Minijogo dentro do iframe da tela do jogo: 1 ponto por clique, vence aos 10. */
export function Minigame() {
  const slug = new URLSearchParams(window.location.search).get("jogo") ?? "";
  const [carga, setCarga] = useState<Carga>({ estado: "carregando" });
  const [pontos, setPontos] = useState(0);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetchGame(slug).then(
      (jogo) => vivo && setCarga({ estado: "ok", jogo }),
      () => vivo && setCarga({ estado: "404" }),
    );
    return () => {
      vivo = false;
    };
  }, [slug]);

  if (carga.estado === "carregando") return <p className="p-4 text-slate-300">{t.jogar.carregando}</p>;
  if (carga.estado === "404") return <p className="p-4 text-slate-300">{t.jogar.minigame.naoEncontrado}</p>;

  const m = t.jogar.minigame;
  const venceu = pontos >= META;

  function pontuar() {
    if (pausado || venceu) return;
    const novo = pontos + 1;
    setPontos(novo);
    window.parent.postMessage({ tipo: "pontuacao", pontos: novo }, window.location.origin);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-slate-100">
      <GameCover slug={carga.jogo.slug} nome={carga.jogo.nome} className="h-32 w-24 rounded" />
      <p className="text-lg font-semibold text-white">{carga.jogo.nome}</p>
      <p>{m.pontos(pontos)}</p>
      {venceu && <p className="font-semibold text-emerald-300">{m.venceu}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={venceu}
          onClick={pontuar}
          className="rounded-md bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {m.pontuar}
        </button>
        <button
          type="button"
          onClick={() => setPausado((p) => !p)}
          className="rounded-md border border-slate-600 px-4 py-2 text-slate-100 hover:bg-slate-800"
        >
          {pausado ? m.continuar : m.pausar}
        </button>
      </div>
    </main>
  );
}
