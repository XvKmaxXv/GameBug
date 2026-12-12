import { INCIDENT_TYPES, type IncidentType } from "@gamebug/shared";
import { roll } from "../bugs/engine";

/** Uma surpresa da agenda de um login. */
export interface ScheduledIncident {
  tipo: IncidentType;
  /** Só na manutenção: o instante do aviso (15 s antes do início). */
  avisoEm: Date | null;
  inicio: Date;
  fim: Date;
  /** Só na lentidão. */
  atrasoMs: number | null;
}

export type SurpriseProfile = "unstable" | "chaos";

export const HORIZONTE_PADRAO_MS = 7_200_000;
export const AVISO_MANUTENCAO_MS = 15_000;

interface Range {
  readonly min: number;
  readonly max: number;
}

const FAIXAS = {
  unstable: { primeira: { min: 60, max: 120 }, intervalo: { min: 120, max: 240 } },
  chaos: { primeira: { min: 180, max: 300 }, intervalo: { min: 300, max: 480 } },
} as const satisfies Record<SurpriseProfile, { primeira: Range; intervalo: Range }>;

const DURACAO_S: Range = { min: 10, max: 30 };
const ATRASO_MS: Range = { min: 2000, max: 5000 };

/** Inteiro em [min, max], determinístico por seed e chave. */
function between(seed: string, key: string, r: Range): number {
  return r.min + Math.floor(roll(seed, key, 0) * (r.max - r.min + 1));
}

/**
 * Agenda de surpresas de um login, determinística pela seed. Os instantes contam a partir do login
 * (`loginAt`), então o mesmo par seed + perfil dá os mesmos deslocamentos em qualquer login.
 * O próximo intervalo conta a partir do fim da anterior; para quando o início passa do horizonte.
 */
export function surpriseSchedule(
  seed: string,
  perfil: SurpriseProfile,
  loginAt: Date,
  horizonteMs: number = HORIZONTE_PADRAO_MS,
): ScheduledIncident[] {
  const faixas = FAIXAS[perfil];
  const limite = loginAt.getTime() + horizonteMs;
  const agenda: ScheduledIncident[] = [];
  let cursor = loginAt.getTime();

  for (let i = 0; ; i++) {
    const k = (campo: string) => `incidente:${i}:${campo}`;
    const espera = between(seed, k("intervalo"), i === 0 ? faixas.primeira : faixas.intervalo) * 1000;
    const tipo = INCIDENT_TYPES[Math.floor(roll(seed, k("tipo"), 0) * INCIDENT_TYPES.length)]!;
    const duracao = between(seed, k("duracao"), DURACAO_S) * 1000;

    const sorteado = cursor + espera;
    const manutencao = tipo === "manutencao";
    const inicio = manutencao ? sorteado + AVISO_MANUTENCAO_MS : sorteado;
    if (inicio > limite) break;

    const fim = inicio + duracao;
    agenda.push({
      tipo,
      avisoEm: manutencao ? new Date(sorteado) : null,
      inicio: new Date(inicio),
      fim: new Date(fim),
      atrasoMs: tipo === "lentidao" ? between(seed, k("atraso"), ATRASO_MS) : null,
    });
    cursor = fim;
  }
  return agenda;
}
