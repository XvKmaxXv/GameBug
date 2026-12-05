import { brasiliaMidnight } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import type { Env } from "../config/env";

/** Vencimento (00:00 de Brasília do dia `dia`), com o desvio da virada UTC se o bug estiver ligado. */
export function vencimentoDoDia(session: TestSession, env: Env, dia: string): Date {
  const meiaNoite = brasiliaMidnight(dia);
  // ⚠️ Bug proposital (RNT_VIRADA_UTC): o vencimento é a meia-noite UTC do dia, 3 h antes da de Brasília.
  return isActive(session, "RNT_VIRADA_UTC", env) ? new Date(meiaNoite.getTime() - 3 * 3_600_000) : meiaNoite;
}

/** Dias que entram na soma do vencimento. */
export function diasDeSoma(session: TestSession, env: Env, dias: number): number {
  // ⚠️ Bug proposital (RNT_VENCE_DIA_ANTES): o vencimento usa N − 1 dias.
  return isActive(session, "RNT_VENCE_DIA_ANTES", env) ? dias - 1 : dias;
}
