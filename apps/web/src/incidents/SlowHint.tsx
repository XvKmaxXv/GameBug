import { t } from "@/i18n/pt-BR";
import { useSlowHint } from "./useSlowHint";

/** Embaixo de um botão de ação: avisa quando a ação passa de 5 s sem resposta. */
export function SlowHint({ ativo }: { ativo: boolean }) {
  const lento = useSlowHint(ativo);
  if (!lento) return null;
  return (
    <p role="status" className="text-sm text-amber-200">
      {t.incidentes.demorando}
    </p>
  );
}
