import { cn } from "@/lib/utils";
import { PRICE_TIGHT } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

export const formatBRL = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Preço vigente; em promoção, o original riscado ao lado. */
export function Price({
  preco,
  promocional,
  emPromocao,
  testId,
  className,
  variacao = true,
}: {
  preco: number;
  promocional: number | null;
  emPromocao: boolean;
  testId?: string | undefined;
  className?: string;
  /** false fora do card da listagem: a variação de preço cortado é só do card. */
  variacao?: boolean;
}) {
  const apertado = useVariant(PRICE_TIGHT) && variacao;
  const vigente = emPromocao && promocional !== null ? promocional : preco;
  return (
    <p data-testid={testId} className={cn("flex items-baseline gap-2", className)}>
      <span
        className={cn(
          "font-semibold text-white",
          apertado && vigente >= 100 && "inline-block w-[3.25rem] truncate whitespace-nowrap",
        )}
      >
        {formatBRL(vigente)}
      </span>
      {emPromocao && promocional !== null && <s className="text-xs text-slate-400">{formatBRL(preco)}</s>}
    </p>
  );
}
