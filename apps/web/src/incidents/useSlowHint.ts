import { useEffect, useState } from "react";

/** Prazo, em ms, a partir do qual uma ação sem resposta ganha a dica de lentidão. */
export const DICA_LENTIDAO_MS = 5000;

/** true depois de `ms` com `ativo` ligado; volta a false assim que `ativo` desliga. */
export function useSlowHint(ativo: boolean, ms = DICA_LENTIDAO_MS): boolean {
  const [lento, setLento] = useState(false);

  useEffect(() => {
    if (!ativo) return;
    const id = setTimeout(() => setLento(true), ms);
    return () => {
      clearTimeout(id);
      setLento(false);
    };
  }, [ativo, ms]);

  return ativo && lento;
}
