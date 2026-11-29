import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false"], { message: "use 'true' ou 'false'" })
  .default("true")
  .transform((v) => v === "true");

const intFromString = (min: number, fallback: number) =>
  z
    .string()
    .default(String(fallback))
    .transform((v, ctx) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < min) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `inteiro maior ou igual a ${min}` });
        return z.NEVER;
      }
      return n;
    });

/** Variáveis de ambiente da API. A API não sobe se alguma for inválida. */
export const envSchema = z.object({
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
