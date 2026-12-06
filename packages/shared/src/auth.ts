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
    /** Nome de exibição do perfil (começa igual ao nome de usuário ou ao nome do cadastro). */
    nome_exibicao: z.string(),
    /** Se a sessão tem foto de perfil. */
    tem_avatar: z.boolean(),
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** E-mail como digitado (o servidor decide a normalização); espaços nas pontas são tolerados. */
export const emailSchema = z
  .string({ required_error: "email é obrigatório", invalid_type_error: "email precisa ser um texto" })
  .max(254, "email pode ter no máximo 254 caracteres")
  .refine((v) => EMAIL_RE.test(v.trim()), "E-mail inválido.");

/** Regra de senha: de 8 a 64 caracteres, com ao menos uma letra e um número. */
export const passwordSchema = z
  .string({ required_error: "senha é obrigatória", invalid_type_error: "senha precisa ser um texto" })
  .min(8, "A senha precisa ter de 8 a 64 caracteres.")
  .max(64, "A senha precisa ter de 8 a 64 caracteres.")
  .regex(/[A-Za-z]/, "A senha precisa ter pelo menos uma letra.")
  .regex(/\d/, "A senha precisa ter pelo menos um número.");

/** Corpo de `POST /api/auth/register`. */
export const registerRequestSchema = z.object({
  nome: z
    .string({ required_error: "nome é obrigatório", invalid_type_error: "nome precisa ser um texto" })
    .refine((v) => v.trim().length >= 2 && v.trim().length <= 60, "O nome precisa ter de 2 a 60 caracteres."),
  email: emailSchema,
  senha: passwordSchema,
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/** Situação de uma conta depois do cadastro ou da confirmação. */
export const accountStatusResponseSchema = z.object({
  email: z.string(),
  status: z.enum(["pendente", "ativa"]),
});
export type AccountStatusResponse = z.infer<typeof accountStatusResponseSchema>;

const codigoSchema = z
  .string({ required_error: "codigo é obrigatório", invalid_type_error: "codigo precisa ser um texto" })
  .regex(/^\d{6}$/, "O código tem 6 dígitos.");
const linkTokenSchema = z
  .string({ required_error: "token é obrigatório", invalid_type_error: "token precisa ser um texto" })
  .min(1, "token é obrigatório")
  .max(200, "token inválido");

/** Corpo de `POST /api/auth/confirm`: e-mail + código, ou o token do link. */
export const confirmRequestSchema = z
  .object({
    email: emailSchema.optional(),
    codigo: codigoSchema.optional(),
    token: linkTokenSchema.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.token !== undefined) return;
    if (v.email === undefined)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Informe o e-mail e o código, ou o token.",
      });
    if (v.codigo === undefined)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["codigo"],
        message: "Informe o e-mail e o código, ou o token.",
      });
  });
export type ConfirmRequest = z.infer<typeof confirmRequestSchema>;

/** Corpo de `POST /api/auth/confirm/resend` e de `POST /api/auth/password/forgot`. */
export const emailRequestSchema = z.object({ email: emailSchema });
export type EmailRequest = z.infer<typeof emailRequestSchema>;

/** Corpo de `POST /api/auth/password/reset`: e-mail + código, ou o token do link, e a nova senha. */
export const resetRequestSchema = z
  .object({
    email: emailSchema.optional(),
    codigo: codigoSchema.optional(),
    token: linkTokenSchema.optional(),
    nova_senha: passwordSchema,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.token !== undefined) return;
    for (const campo of ["email", "codigo"] as const) {
      if (v[campo] === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [campo],
          message: "Informe o e-mail e o código, ou o token.",
        });
      }
    }
  });
export type ResetRequest = z.infer<typeof resetRequestSchema>;

/** Resposta de `POST /api/auth/password/forgot` (sempre a mesma). */
export const forgotResponseSchema = z.object({ mensagem: z.string() });
export type ForgotResponse = z.infer<typeof forgotResponseSchema>;
