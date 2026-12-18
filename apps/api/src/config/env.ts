import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false"], { message: "use 'true' ou 'false'" })
  .default("true")
  .transform((v) => v === "true");

/** Só dígitos decimais: `Number()` aceitaria também "", "0x10" e "1e3". */
const DECIMAL = /^\d+$/;

const intFromString = (min: number, fallback: number) =>
  z
    .string()
    .default(String(fallback))
    .transform((v, ctx) => {
      const n = DECIMAL.test(v) ? Number(v) : NaN;
      if (!Number.isSafeInteger(n) || n < min) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `inteiro maior ou igual a ${min}` });
        return z.NEVER;
      }
      return n;
    });

const EXEMPLO = /TROQUE/i;
const MENSAGEM_EXEMPLO = "valor de exemplo; troque antes de publicar";

/** Variáveis de ambiente da API. A API não sobe se alguma for inválida. */
export const envSchema = z
  .object({
    APP_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url("URL inválida"),
    SECRET_KEY: z.string({ required_error: "obrigatória" }).min(32, "mínimo de 32 caracteres"),
    ADMIN_PASSWORD: z.string({ required_error: "obrigatória" }).min(8, "mínimo de 8 caracteres"),
    BUGS_ENABLED: booleanFromString,
    CHAOS_BUG_COUNT: intFromString(0, 5),
    CORS_ORIGINS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length > 0),
      ),
    PORT: intFromString(1, 3000),
    /** Validade do token de acesso, no relógio do login. */
    ACCESS_TOKEN_MINUTES: intFromString(1, 15),
    /** Inatividade que encerra a sessão, no relógio do login. */
    SESSION_IDLE_MINUTES: intFromString(1, 30),
    /** Duração máxima da sessão, no relógio do login. */
    SESSION_MAX_HOURS: intFromString(1, 2),
    /** Senha comum dos usuários de teste pré-cadastrados (aparece na tela de login). */
    TEST_USERS_PASSWORD: z.string().min(8, "mínimo de 8 caracteres").default("gamebug123"),
    /** Quantos proxies confiáveis ficam na frente da API (define o IP real e o protocolo). */
    TRUST_PROXY_HOPS: intFromString(0, 1),
    /** Limite de requisições por IP por minuto. 0 = desligado. */
    RATE_LIMIT_PER_MINUTE: intFromString(0, 0),
    /**
     * Limite por IP por minuto das rotas com `@LimiteLogin()`: `/api/auth/login`, `/api/auth/register`,
     * `/api/auth/confirm`, `/api/auth/confirm/resend`, `/api/auth/password/forgot` e
     * `/api/auth/password/reset`. 0 = desligado.
     */
    RATE_LIMIT_LOGIN_PER_MINUTE: intFromString(0, 0),
    /**
     * Endereço público do site (ex.: https://gamebug.com.br), usado nos links dos e-mails. Sem ele, o link
     * sai do Origin/Host da requisição, que qualquer cliente forja. Obrigatória em production.
     */
    PUBLIC_ORIGIN: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined || v === "") return undefined;
        const url = URL.canParse(v) ? new URL(v) : null;
        if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "use uma URL http:// ou https://" });
          return z.NEVER;
        }
        return url.origin;
      }),
  })
  .superRefine((env, ctx) => {
    if (env.APP_ENV !== "production") return;
    if (!env.PUBLIC_ORIGIN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["PUBLIC_ORIGIN"],
        message: "obrigatória em production",
      });
    }
    for (const key of ["SECRET_KEY", "ADMIN_PASSWORD"] as const) {
      if (EXEMPLO.test(env[key])) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: MENSAGEM_EXEMPLO });
      }
    }
    try {
      const senha = decodeURIComponent(new URL(env.DATABASE_URL).password);
      if (senha === "gamebug" || EXEMPLO.test(senha)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DATABASE_URL"], message: MENSAGEM_EXEMPLO });
      }
    } catch {
      // URL inválida: já reportada pelo próprio campo.
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Valida o ambiente. Se algo for inválido, lança um Error que lista cada variável inválida pelo nome.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const linhas = result.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Variáveis de ambiente inválidas:\n${linhas.join("\n")}`);
  }
  return result.data;
}
