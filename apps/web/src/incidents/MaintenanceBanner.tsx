import { useEffect, useState } from "react";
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

  if (inicio === null) return null;
  const restante = Math.ceil((inicio - agora) / 1000);
  if (restante <= 0) return null;
  return (
    <div className="sticky top-0 z-40 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-sm font-medium text-amber-100">
      {t.incidentes.manutencaoEm(restante)}
    </div>
  );
}
