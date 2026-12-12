import type { AppNotification, IncidentEvent } from "@gamebug/shared";
import { useEffect, useRef } from "react";
import { ApiError, apiFetch } from "@/api/client";

export interface StreamHandlers {
  /** O canal abriu. `reconexao`: não é a primeira abertura desta sessão. */
  readonly onOpen: (reconexao: boolean) => void;
  readonly onNotificacao: (notificacao: AppNotification) => void;
  readonly onIncidente: (evento: IncidentEvent) => void;
}

/** Espera antes de reabrir um canal que o navegador desistiu de reconectar. */
export const NOVA_TENTATIVA_MS = 5000;

function dados<T>(evento: Event): T | null {
  try {
    return JSON.parse((evento as MessageEvent<string>).data) as T;
  } catch {
    return null;
  }
}

/**
 * Mantém um `EventSource` aberto em `url` (null = fechado), um por `chave` (a sessão): trocar de sessão
 * fecha o canal da anterior e abre outro, do zero. O navegador reconecta sozinho, com o
 * `Last-Event-ID`. Quando ele desiste (a reconexão respondeu 503 ou 401), a tela confere a sessão
 * (`/auth/me`, que renova o token) e reabre o canal com `?ultimo=` depois de `NOVA_TENTATIVA_MS`; se a
 * sessão acabou, para (o `AuthProvider` trata a expiração e o `url` vira null).
 */
export function useEventStream(url: string | null, chave: string | null, handlers: StreamHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!url) return;
    let ativo = true;
    let fonte: EventSource | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let aberturas = 0;
    let ultimo = "";

    const agendar = () => {
      espera = setTimeout(() => void retomar(), NOVA_TENTATIVA_MS);
    };

    const retomar = async () => {
      try {
        await apiFetch("/auth/me");
      } catch (e) {
        if (!ativo || (e instanceof ApiError && e.status === 401)) return;
        agendar();
        return;
      }
      if (ativo) abrir();
    };

    const abrir = () => {
      const es = new EventSource(ultimo ? `${url}?ultimo=${encodeURIComponent(ultimo)}` : url);
      fonte = es;
      es.addEventListener("open", () => {
        aberturas += 1;
        ref.current.onOpen(aberturas > 1);
      });
      es.addEventListener("notificacao", (ev) => {
        const id = ev.lastEventId;
        if (id) ultimo = id;
        const n = dados<AppNotification>(ev);
        if (n) ref.current.onNotificacao(n);
      });
      es.addEventListener("incidente", (ev) => {
        const e = dados<IncidentEvent>(ev);
        if (e) ref.current.onIncidente(e);
      });
      es.addEventListener("error", () => {
        // Enquanto o estado não é CLOSED, o próprio navegador está reconectando.
        if (es.readyState !== EventSource.CLOSED || !ativo) return;
        es.close();
        agendar();
      });
    };

    abrir();
    return () => {
      ativo = false;
      clearTimeout(espera);
      fonte?.close();
    };
  }, [url, chave]);
}
