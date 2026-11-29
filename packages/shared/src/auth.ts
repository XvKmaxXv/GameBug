import { z } from "zod";
import { seedSchema } from "./seed";

const obrigatorio = (campo: string, max: number) =>
  z
    .string({ required_error: `${campo} é obrigatório`, invalid_type_error: `${campo} precisa ser um texto` })
    .min(1, `${campo} é obrigatório`)
    .max(max, `${campo} pode ter no máximo ${max} caracteres`);

/** Corpo de `POST /api/auth/login`. Com `@`, `usuario` é tratado como e-mail. */
export const loginRequestSchema = z.object({
  usuario: obrigatorio("usuario", 254),
  senha: obrigatorio("senha", 128),
  seed: seedSchema.optional(),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Resposta do login e da renovação. */
export const loginResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.literal("Bearer"),
  /** Quando o token de acesso vence, no relógio do login da sessão. */
  expira_em: z.string().datetime({ offset: true }),
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

/** Resposta de `GET /api/auth/me`. Nunca traz os bugs ativos. */
export const meResponseSchema = z.object({
  usuario: z.object({
    login: z.string(),
    nome: z.string(),
    tipo: z.enum(["pre_cadastrado", "conta"]),
  }),
  sessao: z.object({
    id: z.string().uuid(),
    inicio: z.string().datetime({ offset: true }),
    /** Fim da duração máxima da sessão. */
    expira_em: z.string().datetime({ offset: true }),
    /** Hora do relógio de teste do produto. */
    agora: z.string().datetime({ offset: true }),
    seed: z.string().nullable(),
  }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
