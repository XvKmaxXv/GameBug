import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/i18n/pt-BR";
import { useIncidentEvents } from "@/realtime/NotificationsProvider";

/** Faixa fixa no topo, da manutenção avisada até ela começar: "Manutenção em N s". */
export function MaintenanceBanner() {
  const evento = useIncidentEvents();
  const inicio =
    evento?.tipo === "manutencao" && evento.status === "avisado" ? Date.parse(evento.inicio) : null;
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    if (inicio === null) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [inicio]);

  const restante = inicio === null ? 0 : Math.ceil((inicio - agora) / 1000);
  const visivel = restante > 0;

  // A faixa fica presa no topo: a rolagem até um elemento (foco, âncora) para abaixo dela, sem escondê-lo.
  const faixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!visivel) return;
    const raiz = document.documentElement;
    raiz.style.scrollPaddingTop = `${faixa.current?.offsetHeight ?? 0}px`;
    return () => {
      raiz.style.scrollPaddingTop = "";
    };
  }, [visivel]);

  if (!visivel) return null;
  return (
    <div
      ref={faixa}
      className="sticky top-0 z-40 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-sm font-medium text-amber-100"
    >
      {t.incidentes.manutencaoEm(restante)}
    </div>
  );
}
