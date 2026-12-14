import { t } from "@/i18n/pt-BR";
import { STARS_FLOOR } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

export const formatNota = (nota: number) =>
  nota.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Estrelas da nota (cheia, meia a partir de ,5, vazia) e o número ao lado. */
export function Stars({ nota }: { nota: number | null }) {
  const piso = useVariant(STARS_FLOOR);
  if (nota === null) return <p className="text-xs text-slate-400">{t.catalogo.semAvaliacoes}</p>;
  const cheias = Math.floor(nota);
  const meia = !piso && nota - cheias >= 0.5;
  const texto = formatNota(nota);
  return (
    <p role="img" className="flex items-center gap-1 text-sm" aria-label={t.catalogo.notaDe(texto)}>
      <span aria-hidden="true" className="tracking-tight">
        {Array.from({ length: 5 }, (_, i) => {
          const tipo = i < cheias ? "cheia" : i === cheias && meia ? "meia" : "vazia";
          return (
            <span
              key={i}
              data-estrela={tipo}
              className={tipo === "vazia" ? "text-slate-600" : "text-amber-400"}
            >
              {tipo === "meia" ? "⯪" : "★"}
            </span>
          );
        })}
      </span>
      <span className="text-slate-300">{texto}</span>
    </p>
  );
}
