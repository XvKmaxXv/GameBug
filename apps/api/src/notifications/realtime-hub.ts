import { Injectable, Logger } from "@nestjs/common";
import type { AppNotification, IncidentEvent } from "@gamebug/shared";

/** Evento do canal em tempo real de uma sessão. */
export type HubEvent =
  { tipo: "notificacao"; seq: number; dados: AppNotification } | { tipo: "incidente"; dados: IncidentEvent };

export type HubListener = (e: HubEvent) => void;

/** Intervalos do canal: o tick confere a sessão e sincroniza; o ping mantém a conexão viva. */
export const REALTIME_TIMINGS = Symbol("REALTIME_TIMINGS");
export interface RealtimeTimings {
  tickMs: number;
  pingMs: number;
}
export const DEFAULT_REALTIME_TIMINGS: RealtimeTimings = { tickMs: 5000, pingMs: 15000 };

/**
 * Distribui os eventos de cada sessão para os canais abertos dela, dentro do processo.
 * Sem canal aberto, o evento se perde: a reconexão recupera as notificações pela sequência.
 */
@Injectable()
export class RealtimeHub {
  private readonly logger = new Logger(RealtimeHub.name);
  private readonly listeners = new Map<string, Set<HubListener>>();

  /** Inscreve um canal da sessão. Devolve a função que cancela a inscrição. */
  subscribe(sessionId: string, fn: HubListener): () => void {
    let set = this.listeners.get(sessionId);
    if (!set) {
      set = new Set();
      this.listeners.set(sessionId, set);
    }
    set.add(fn);
    return () => {
      const atual = this.listeners.get(sessionId);
      if (!atual) return;
      atual.delete(fn);
      if (atual.size === 0) this.listeners.delete(sessionId);
    };
  }

  publish(sessionId: string, e: HubEvent): void {
    for (const fn of [...(this.listeners.get(sessionId) ?? [])]) {
      try {
        fn(e);
      } catch (err) {
        // Um canal com problema não impede os outros de receber.
        this.logger.warn(
          `Canal da sessão falhou ao receber evento: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
}
