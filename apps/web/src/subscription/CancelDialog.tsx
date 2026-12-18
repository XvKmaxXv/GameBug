import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { MODAL_PLAIN } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

const FOCAVEIS =
  "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

interface CancelDialogProps {
  /** O texto do diálogo, já pronto: até quando o acesso continua, ou o encerramento imediato (pendente). */
  readonly texto: string;
  /** Erro da última tentativa (ex.: 409); mostrado dentro do diálogo, que continua aberto. */
  readonly erro?: string | undefined;
  /** "Tentar de novo" do cancelamento que ficou sem resposta ou com 503, mostrado junto do erro. */
  readonly repetir?: ReactNode;
  readonly onConfirmar: () => void;
  readonly onFechar: () => void;
  readonly ocupado?: boolean;
}

/**
 * Confirmação do cancelamento. Modal acessível: `role="dialog"`, `aria-modal`, rotulado pelo título,
 * foco movido para dentro e preso, Esc fecha e o foco volta ao elemento que abriu.
 */
export function CancelDialog({
  texto,
  erro,
  repetir,
  onConfirmar,
  onFechar,
  ocupado = false,
}: CancelDialogProps) {
  const simples = useVariant(MODAL_PLAIN);
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;

  useEffect(() => {
    if (simples) return;
    const origem = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const caixaAtual = caixa.current;
    caixaAtual?.querySelector<HTMLElement>(FOCAVEIS)?.focus();

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        fechar.current();
        return;
      }
      if (e.key !== "Tab" || !caixaAtual) return;
      const itens = Array.from(caixaAtual.querySelectorAll<HTMLElement>(FOCAVEIS));
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (!primeiro || !ultimo) return;
      const atual = document.activeElement;
      const dentro = caixaAtual.contains(atual);
      if (e.shiftKey && (atual === primeiro || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (atual === ultimo || !dentro)) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      origem?.focus();
    };
  }, [simples]);

  const conteudo = (
    <>
      <h2 id="cancelar-titulo" className="text-lg font-semibold text-white">
        {t.assinatura.dialogoTitulo}
      </h2>
      <p className="text-slate-300">{texto}</p>
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {erro && repetir}
      <div className="flex gap-2">
        <Button type="button" onClick={onConfirmar} disabled={ocupado}>
          {t.assinatura.cancelar}
        </Button>
        <Button type="button" variant="outline" onClick={onFechar}>
          {t.assinatura.dialogoVoltar}
        </Button>
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      {simples ? (
        <div className="flex max-w-md flex-col gap-4 rounded-lg border border-slate-700 bg-slate-900 p-6">
          {conteudo}
        </div>
      ) : (
        <div
          ref={caixa}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancelar-titulo"
          className="flex max-w-md flex-col gap-4 rounded-lg border border-slate-700 bg-slate-900 p-6"
        >
          {conteudo}
        </div>
      )}
    </div>
  );
}
