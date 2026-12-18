import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { CLOCK_EVENT } from "@/api/client";

/**
 * Diferença tolerada entre duas leituras do relógio da sessão, descontada a hora do computador. Cobre a
 * demora da resposta (inclusive com lentidão simulada); um avanço do relógio pela API passa disso.
 */
const TOLERANCIA_MS = 5_000;

/**
 * Relê as consultas quando o relógio da sessão muda por fora (ex.: `POST /api/test/clock/advance` numa suíte de
 * API). Sem isso, o cache de 30 s mostraria pedidos, aluguéis e assinatura de antes do avanço.
 * A hora chega pelo `CLOCK_EVENT`, que o `apiFetch` dispara com o `agora` de `/auth/me` e do carrinho.
 */
export function useSessionClock(): void {
  const client = useQueryClient();
  const desvio = useRef<number | null>(null);

  useEffect(() => {
    const ouvir = (e: Event) => {
      const agora = Date.parse((e as CustomEvent<string>).detail);
      if (Number.isNaN(agora)) return;
      const novo = agora - Date.now();
      const antes = desvio.current;
      desvio.current = novo;
      if (antes !== null && Math.abs(novo - antes) > TOLERANCIA_MS) void client.invalidateQueries();
    };
    window.addEventListener(CLOCK_EVENT, ouvir);
    return () => window.removeEventListener(CLOCK_EVENT, ouvir);
  }, [client]);
}
