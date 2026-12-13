import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import type { Retry } from "./useRetry";

/** "Tentar de novo" de uma ação que falhou sem resposta ou com 503 (some quando não há o que repetir). */
export function RetryButton({ retry, disabled = false }: { retry: Retry; disabled?: boolean }) {
  if (!retry.disponivel) return null;
  return (
    <Button
      type="button"
      variant="outline"
      className="self-start"
      disabled={disabled || retry.repetindo}
      onClick={() => void retry.tentarDeNovo()}
    >
      {t.incidentes.tentarDeNovo}
    </Button>
  );
}
