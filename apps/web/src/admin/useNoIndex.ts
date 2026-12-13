import { useEffect } from "react";
import { t } from "@/i18n/pt-BR";

/** Enquanto o admin está montado: `<meta name="robots" content="noindex">` e o título "GameBug Admin". */
export function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    const tituloAnterior = document.title;
    document.title = t.admin.tituloPagina;
    return () => {
      meta.remove();
      document.title = tituloAnterior;
    };
  }, []);
}
