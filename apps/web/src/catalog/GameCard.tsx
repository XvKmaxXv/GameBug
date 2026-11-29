import type { GameSummary } from "@gamebug/shared";
import { Link } from "react-router-dom";
import { t } from "@/i18n/pt-BR";
import { COVER_ALT } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { GameCover } from "./cover";
import { Price } from "./Price";
import { Stars } from "./Stars";

/** Slug fixo da capa alternativa (variação de apresentação controlada pelo servidor). */
const CAPA_ALTERNATIVA: Readonly<Record<string, string>> = { "estrela-de-ferro": "vale-dos-ecos" };

/** Arte da capa de um jogo, com a variação de apresentação aplicada. */
export function useCoverSlug(slug: string): string {
  const alternativa = useVariant(COVER_ALT);
  return (alternativa && CAPA_ALTERNATIVA[slug]) || slug;
}

/**
 * Card de um jogo. `testIds` marca o card da listagem: só ele tem data-testid (a home não tem) e só nele
 * vale a variação de preço cortado, como diz o gabarito.
 */
export function GameCard({ jogo, testIds = false }: { jogo: GameSummary; testIds?: boolean }) {
  const capa = useCoverSlug(jogo.slug);
  return (
    <article
      data-testid={testIds ? `jogos-card-${jogo.slug}` : undefined}
      className="flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-slate-950/60 transition-colors hover:border-violet-500/60"
    >
      <Link to={`/jogos/${jogo.slug}`} className="flex flex-col gap-2 focus-visible:outline-none">
        <div className="relative aspect-[3/4] w-full">
          <GameCover slug={capa} nome={jogo.nome} className="h-full w-full" />
          {jogo.em_promocao && (
            <span className="absolute left-2 top-2 rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">
              {t.catalogo.emPromocao}
            </span>
          )}
        </div>
        <h3 className="px-3 text-sm font-semibold text-white">{jogo.nome}</h3>
      </Link>
      <div className="flex flex-col gap-1 px-3 pb-3">
        <Stars nota={jogo.nota} />
        <Price
          preco={jogo.preco}
          promocional={jogo.preco_promocional}
          emPromocao={jogo.em_promocao}
          testId={testIds ? `jogos-preco-${jogo.slug}` : undefined}
          variacao={testIds}
        />
      </div>
    </article>
  );
}
