import { useState } from "react";
import { GameCover } from "@/catalog/cover";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

const VARIANTES = [0, 1, 2, 3] as const;

/**
 * Galeria do detalhe: a imagem grande, miniaturas (botões com aria-pressed) e setas que dão a volta.
 * `slugCapa` é a arte da capa (variante 0), que pode ser trocada pela variação de apresentação.
 */
export function Gallery({ slug, slugCapa, nome }: { slug: string; slugCapa: string; nome: string }) {
  const [atual, setAtual] = useState(0);
  const arte = (v: number) => (v === 0 ? slugCapa : slug);
  const mover = (passo: number) => setAtual((a) => (a + passo + VARIANTES.length) % VARIANTES.length);
  const variante = VARIANTES[atual] ?? 0;

  return (
    <section aria-label={t.detalhe.galeria(nome)} className="flex flex-col gap-3">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-slate-800">
        <GameCover slug={arte(variante)} nome={nome} variante={variante} className="h-full w-full" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t.detalhe.anterior}
          onClick={() => mover(-1)}
          className="absolute left-2 top-1/2 -translate-y-1/2 bg-slate-950/70"
        >
          <span aria-hidden="true">‹</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t.detalhe.proxima}
          onClick={() => mover(1)}
          className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-950/70"
        >
          <span aria-hidden="true">›</span>
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {VARIANTES.map((v, i) => (
          <button
            key={v}
            type="button"
            aria-label={t.detalhe.verImagem(i + 1)}
            aria-pressed={atual === i}
            onClick={() => setAtual(i)}
            className={cn(
              "aspect-[3/4] overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400",
              atual === i ? "border-violet-400" : "border-transparent opacity-70 hover:opacity-100",
            )}
          >
            <span aria-hidden="true">
              <GameCover slug={arte(v)} nome={nome} variante={v} className="h-full w-full" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
