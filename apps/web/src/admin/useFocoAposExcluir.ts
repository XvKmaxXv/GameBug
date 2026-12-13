import { useEffect, useRef } from "react";

/**
 * Ao fechar a confirmação de exclusão (`excluindo` volta a `null`) com o foco perdido (no `body`, porque o
 * botão Confirmar sumiu), leva o foco ao título da página. Se o foco já está em outro lugar (o botão que abriu
 * a confirmação, num cancelamento, ou um formulário aberto no meio), não mexe. Ponha o `ref` num `h1` com `tabIndex={-1}`.
 */
export function useFocoAposExcluir(excluindo: string | null) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    const fechou = anterior.current !== null && excluindo === null;
    anterior.current = excluindo;
    if (fechou && (!document.activeElement || document.activeElement === document.body)) {
      titulo.current?.focus();
    }
  }, [excluindo]);
  return titulo;
}
