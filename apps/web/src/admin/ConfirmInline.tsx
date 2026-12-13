import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

interface ConfirmInlineProps {
  readonly pergunta: string;
  readonly onConfirmar: () => void;
  readonly onCancelar: () => void;
  /** Confirmação em andamento: os botões ficam desligados. */
  readonly ocupado?: boolean;
}

/**
 * Confirmação no lugar (sem modal): um `alertdialog` com a pergunta, "Confirmar" (com o foco) e
 * "Cancelar". Esc ou "Cancelar" cancelam e devolvem o foco ao elemento que abriu a confirmação.
 */
export function ConfirmInline({ pergunta, onConfirmar, onCancelar, ocupado = false }: ConfirmInlineProps) {
  // O elemento com o foco quando a confirmação abre: o botão que a abriu.
  const [abridor] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const confirmar = useRef<HTMLButtonElement>(null);
  const perguntaId = useId();

  useEffect(() => confirmar.current?.focus(), []);

  const caixa = useRef<HTMLDivElement>(null);
  const cancelar = () => {
    onCancelar();
    abridor?.focus();
  };
  // A função mais nova, para o ouvinte do teclado (registrado uma vez só).
  const cancelarAtual = useRef(cancelar);
  useEffect(() => {
    cancelarAtual.current = cancelar;
  });

  // Esc com o foco dentro da confirmação cancela.
  useEffect(() => {
    const teclas = (e: KeyboardEvent) => {
      if (e.key === "Escape" && e.target instanceof Node && caixa.current?.contains(e.target)) {
        cancelarAtual.current();
      }
    };
    document.addEventListener("keydown", teclas);
    return () => document.removeEventListener("keydown", teclas);
  }, []);

  return (
    <div
      role="alertdialog"
      aria-labelledby={perguntaId}
      ref={caixa}
      className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-slate-950 p-3"
    >
      <p id={perguntaId} className="text-sm text-slate-100">
        {pergunta}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          ref={confirmar}
          type="button"
          data-testid="admin-confirmar"
          disabled={ocupado}
          onClick={onConfirmar}
        >
          {t.admin.confirmar.confirmar}
        </Button>
        <Button
          type="button"
          variant="outline"
          data-testid="admin-confirmar-cancelar"
          disabled={ocupado}
          onClick={cancelar}
        >
          {t.admin.confirmar.cancelar}
        </Button>
      </div>
    </div>
  );
}
