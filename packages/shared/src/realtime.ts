import { z } from "zod";

/** Tipos de incidente (ferramentas de teste e surpresas). */
export const INCIDENT_TYPES = [
  "fora_do_ar",
  "pagamento_fora",
  "manutencao",
  "lentidao",
  "queda_conexao",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_ORIGINS = ["comando", "surpresa"] as const;
export const INCIDENT_STATUSES = ["agendado", "avisado", "em_andamento", "encerrado"] as const;

/** Limites e padrões dos parâmetros de `POST /api/test/incident`. */
export const INCIDENT_SEGUNDOS_MIN = 1;
export const INCIDENT_SEGUNDOS_MAX = 600;
export const INCIDENT_SEGUNDOS_PADRAO = 30;
export const INCIDENT_AVISO_MIN = 0;
export const INCIDENT_AVISO_MAX = 300;
export const INCIDENT_AVISO_PADRAO = 30;
export const INCIDENT_ATRASO_MIN = 500;
export const INCIDENT_ATRASO_MAX = 10_000;
export const INCIDENT_ATRASO_PADRAO = 3000;

/** Mensagens fixas do 503 (campo `detail`). */
export const MSG_FORA_DO_AR = "O GameBug está fora do ar no momento. Tente de novo em instantes.";
export const MSG_MANUTENCAO = "Estamos em manutenção. Voltamos em instantes.";
export const MSG_PAGAMENTO_FORA = "O pagamento está indisponível no momento. Tente de novo em instantes.";
export const MSG_INCIDENTE_EM_ANDAMENTO = "Já existe um incidente em andamento nesta sessão.";
export const MSG_NOTIFICACAO_NAO_ENCONTRADA = "Notificação não encontrada.";

/** Valor do campo extra `motivo` do 503: a tela decide por ele, nunca pelo texto. */
export type UnavailableMotivo = "fora_do_ar" | "manutencao" | "pagamento_fora";

const AVISO_SO_MANUTENCAO = "aviso_segundos só vale para manutenção";
const ATRASO_SO_LENTIDAO = "atraso_ms só vale para lentidão";

const intEntre = (campo: string, min: number, max: number) =>
  z
    .number({ invalid_type_error: `${campo} precisa ser um número inteiro` })
    .int(`${campo} precisa ser um número inteiro`)
    .min(min, `${campo} precisa estar entre ${min} e ${max}`)
    .max(max, `${campo} precisa estar entre ${min} e ${max}`);

/**
 * Corpo de `POST /api/test/incident`. Campo que não vale para o tipo é um erro no próprio campo.
 * As descrições vão para o OpenAPI: a API gera o DTO do Swagger deste schema.
 * Saída: `aviso_segundos` só na manutenção e `atraso_ms` só na lentidão; nos outros tipos, null.
 */
export const incidentCreateSchema = z
  .object({
    tipo: z
      .enum(INCIDENT_TYPES, {
        errorMap: () => ({ message: `tipo precisa ser um de: ${INCIDENT_TYPES.join(", ")}` }),
      })
      .describe("Tipo do incidente."),
    segundos: intEntre("segundos", INCIDENT_SEGUNDOS_MIN, INCIDENT_SEGUNDOS_MAX)
      .default(INCIDENT_SEGUNDOS_PADRAO)
      .describe("Duração do incidente, em segundos."),
    aviso_segundos: intEntre("aviso_segundos", INCIDENT_AVISO_MIN, INCIDENT_AVISO_MAX)
      .optional()
      .describe(`Só para manutencao: antecedência do aviso, em segundos (padrão ${INCIDENT_AVISO_PADRAO}).`),
    atraso_ms: intEntre("atraso_ms", INCIDENT_ATRASO_MIN, INCIDENT_ATRASO_MAX)
      .optional()
      .describe(`Só para lentidao: atraso por resposta, em ms (padrão ${INCIDENT_ATRASO_PADRAO}).`),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.aviso_segundos !== undefined && v.tipo !== "manutencao") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["aviso_segundos"], message: AVISO_SO_MANUTENCAO });
    }
    if (v.atraso_ms !== undefined && v.tipo !== "lentidao") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["atraso_ms"], message: ATRASO_SO_LENTIDAO });
    }
  })
  .transform((v) => ({
    tipo: v.tipo,
    segundos: v.segundos,
    aviso_segundos: v.tipo === "manutencao" ? (v.aviso_segundos ?? INCIDENT_AVISO_PADRAO) : null,
    atraso_ms: v.tipo === "lentidao" ? (v.atraso_ms ?? INCIDENT_ATRASO_PADRAO) : null,
  }));
export type IncidentCreate = z.output<typeof incidentCreateSchema>;

/** Incidente como a API devolve. Datas em ISO, hora real. */
export interface Incident {
  id: string;
  tipo: IncidentType;
  origem: (typeof INCIDENT_ORIGINS)[number];
  /** Só na manutenção. */
  aviso_em: string | null;
  inicio: string;
  fim: string;
  /** Só na lentidão. */
  atraso_ms: number | null;
  status: (typeof INCIDENT_STATUSES)[number];
}

/** `GET /api/test/incident`. */
export interface IncidentState {
  atual: Incident | null;
  proximos: Incident[];
}

/** Dados do evento `incidente` do canal em tempo real (sem `origem`). */
export type IncidentEvent = Omit<Incident, "id" | "origem" | "atraso_ms">;

/** Os 9 tipos de notificação. */
export const NOTIFICATION_TYPES = [
  "pedido_confirmado",
  "aluguel_vencendo",
  "aluguel_vencido",
  "teste_terminando",
  "cobranca_aprovada",
  "cobranca_recusada",
  "promocao_terminando",
  "manutencao_programada",
  "manutencao_concluida",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Notificação como a API e o canal devolvem. */
export interface AppNotification {
  id: string;
  tipo: NotificationType;
  titulo: string;
  mensagem: string;
  /** Caminho do site, ou null. */
  link: string | null;
  /** Relógio da sessão, ISO. */
  criada_em: string;
  lida: boolean;
}

/** `GET /api/notifications`. */
export interface NotificationList {
  itens: AppNotification[];
  nao_lidas: number;
}
