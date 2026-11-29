import { z } from "zod";

const parte = (nome: string) =>
  z
    .number({ invalid_type_error: `${nome} precisa ser um número inteiro` })
    .int(`${nome} precisa ser um número inteiro`)
    .min(0, `${nome} não pode ser negativo`)
    .default(0);

/** Corpo de `POST /api/test/clock/advance`: quanto avançar o relógio da sessão. */
export const clockAdvanceSchema = z
  .object({
    dias: parte("dias"),
    horas: parte("horas"),
    minutos: parte("minutos"),
    /** true: avança também o relógio do login (prazos da sessão: token, inatividade, duração máxima). */
    afeta_login: z.boolean({ invalid_type_error: "afeta_login precisa ser true ou false" }).optional(),
  })
  .strict()
  .refine((v) => v.dias + v.horas + v.minutos > 0, {
    message: "Informe um avanço maior que zero.",
    path: [],
  });

export type ClockAdvance = z.infer<typeof clockAdvanceSchema>;

/** Hora atual da sessão segundo o relógio de teste. */
export const clockStateSchema = z.object({
  agora: z.string().datetime({ offset: true }),
  deslocamento_segundos: z.number().int(),
  /** Deslocamento do relógio do login (só cresce; o reset não o volta). */
  deslocamento_login_segundos: z.number().int(),
});

export type ClockState = z.infer<typeof clockStateSchema>;
