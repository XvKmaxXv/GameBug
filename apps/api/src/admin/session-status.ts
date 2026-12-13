import type { TestSession } from "@prisma/client";
import { authNow } from "../clock/clock";
import type { Env } from "../config/env";

export interface SessionStatus {
  status: "ativa" | "encerrada";
  /** O motivo gravado da revogação ou o calculado; null se a sessão está ativa. */
  motivo: string | null;
}

/**
 * Status da sessão pelas regras CORRETAS da Etapa 1, sem olhar bugs e sem gravar nada.
 *
 * Repete de propósito a conta de prazos de `SessionsService.checkDeadlines` em vez de chamá-la: lá existe
 * o desvio proposital AUTH_INATIVIDADE_IGNORADA (e a chamada grava a revogação). O admin é a referência sem
 * bugs, então a inatividade vale aqui para todo usuário. A ordem é a mesma: a duração máxima vence a
 * inatividade, e os limites usam `>` (30 min exatos de inatividade ainda é ativa).
 */
export function sessionStatus(
  s: Pick<
    TestSession,
    "revokedAt" | "revokeReason" | "startedAt" | "lastActivityAt" | "authClockOffsetSeconds"
  >,
  env: Pick<Env, "SESSION_MAX_HOURS" | "SESSION_IDLE_MINUTES">,
  agora: Date,
): SessionStatus {
  if (s.revokedAt) return { status: "encerrada", motivo: s.revokeReason };
  const t = authNow(s, agora).getTime();
  if (t - s.startedAt.getTime() > env.SESSION_MAX_HOURS * 3600_000) {
    return { status: "encerrada", motivo: "duracao_maxima" };
  }
  if (t - s.lastActivityAt.getTime() > env.SESSION_IDLE_MINUTES * 60_000) {
    return { status: "encerrada", motivo: "inatividade" };
  }
  return { status: "ativa", motivo: null };
}
