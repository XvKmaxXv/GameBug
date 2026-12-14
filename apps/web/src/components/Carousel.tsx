import type { GameSummary } from "@gamebug/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GameCover } from "@/catalog/cover";
import { useCoverSlug } from "@/catalog/GameCard";
import { Price } from "@/catalog/Price";
import { Stars } from "@/catalog/Stars";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

function Slide({
  jogo,
  posicao,
  total,
  visivel,
}: {
  jogo: GameSummary;
  posicao: number;
  total: number;
  visivel: boolean;
}) {
  const capa = useCoverSlug(jogo.slug);
  return (
    <div
      role="group"
      aria-roledescription={t.carrossel.slide}
      aria-label={t.carrossel.posicao(posicao, total)}
      hidden={!visivel}
    >
      <Link
        to={`/jogos/${jogo.slug}`}
        className="grid overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 focus-visible:outline-2 focus-visible:outline-violet-400 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <div className="aspect-[3/4] sm:aspect-auto sm:h-80">
          <GameCover slug={capa} nome={jogo.nome} className="h-full w-full" />
        </div>
        <div className="flex flex-col justify-center gap-3 p-6">
          <h3 className="text-2xl font-bold text-white">{jogo.nome}</h3>
          <Stars nota={jogo.nota} />
          <Price
            preco={jogo.preco}
            promocional={jogo.preco_promocional}
            emPromocao={jogo.em_promocao}
            variacao={false}
            className="text-lg"
          />
          <span className="text-sm font-medium text-violet-300">{t.carrossel.verJogo} →</span>
        </div>
      </Link>
    </div>
  );
}

const MOVIMENTO_REDUZIDO = "(prefers-reduced-motion: reduce)";

/**
 * Carrossel dos destaques: troca sozinho a cada `intervaloMs`, com setas e indicadores.
 * Pausa enquanto o mouse está em cima ou o foco está dentro. Qualquer troca reinicia a contagem.
 * O botão "Pausar" para a troca automática até "Retomar". Com `prefers-reduced-motion`, o carrossel
 * começa parado.
 */
export function Carousel({ itens, intervaloMs = 5000 }: { itens: GameSummary[]; intervaloMs?: number }) {
  const [atual, setAtual] = useState(0);
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  const movimentoReduzido = useMediaQuery(MOVIMENTO_REDUZIDO);
  // null = o usuário ainda não escolheu; vale a preferência do sistema.
  const [paradoPeloUsuario, setParadoPeloUsuario] = useState<boolean | null>(null);
  const parado = paradoPeloUsuario ?? movimentoReduzido;
  const pausado = parado || mouse || foco;
  const total = itens.length;
  const ir = (i: number) => setAtual(((i % total) + total) % total);

  useEffect(() => {
    if (pausado || total < 2) return;
    const id = setTimeout(() => setAtual((a) => (a + 1) % total), intervaloMs);
    return () => clearTimeout(id);
  }, [atual, pausado, total, intervaloMs]);

  if (total === 0) return null;

  return (
    <section
      aria-roledescription={t.carrossel.tipo}
      aria-label={t.carrossel.rotulo}
      className="flex flex-col gap-3"
      onMouseEnter={() => setMouse(true)}
      onMouseLeave={() => setMouse(false)}
      onFocus={() => setFoco(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFoco(false);
      }}
    >
      <div className="relative">
        <div aria-live={pausado ? "polite" : "off"}>
          {itens.map((j, i) => (
            <Slide key={j.id} jogo={j} posicao={i + 1} total={total} visivel={i === atual} />
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t.carrossel.anterior}
          onClick={() => ir(atual - 1)}
          className="absolute left-2 top-1/2 -translate-y-1/2 bg-slate-950/70"
        >
          <span aria-hidden="true">‹</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t.carrossel.proximo}
          onClick={() => ir(atual + 1)}
          className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-950/70"
        >
          <span aria-hidden="true">›</span>
        </Button>
      </div>
      <div className="flex items-center justify-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={parado ? t.carrossel.retomar : t.carrossel.pausar}
          onClick={() => setParadoPeloUsuario(!parado)}
          className="h-7 w-7"
        >
          <span aria-hidden="true">{parado ? "▶" : "❚❚"}</span>
        </Button>
        {itens.map((j, i) => (
          <button
            key={j.id}
            type="button"
            aria-label={t.carrossel.irPara(i + 1)}
            aria-current={i === atual ? "true" : undefined}
            onClick={() => ir(i)}
            className={cn(
              "h-2.5 w-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400",
              i === atual ? "bg-violet-400" : "bg-slate-600 hover:bg-slate-400",
            )}
          />
        ))}
      </div>
    </section>
  );
}
