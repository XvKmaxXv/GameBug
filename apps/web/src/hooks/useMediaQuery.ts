import { useSyncExternalStore } from "react";

/** true enquanto a media query casar; acompanha mudanças de tamanho da janela. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Abaixo de 768px o layout é de celular. */
export const MOBILE_QUERY = "(max-width: 767px)";
