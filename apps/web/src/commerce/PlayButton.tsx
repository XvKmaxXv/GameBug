import { useMutation } from "@tanstack/react-query";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { play } from "./api";

/** "Jogar": pede acesso à API; mostra o aviso de início ou a mensagem de recusa. */
export function PlayButton({
  jogoId,
  nome,
  desativado,
  className = "items-end",
}: {
  jogoId: number;
  nome: string;
  desativado?: boolean;
  className?: string;
}) {
  const jogar = useMutation({ mutationFn: () => play(jogoId) });
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <Button type="button" disabled={desativado || jogar.isPending} onClick={() => jogar.mutate()}>
        {t.biblioteca.jogar}
      </Button>
      {jogar.isSuccess && (
        <p role="status" className="text-sm text-emerald-300">
          {t.biblioteca.iniciando(nome)}
        </p>
      )}
      {jogar.isError && (
        <p role="alert" className="text-sm text-red-300">
          {errorMessage(jogar.error)}
        </p>
      )}
    </div>
  );
}
