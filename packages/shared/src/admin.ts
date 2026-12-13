import { z } from "zod";

/** Login errado do admin (mesma mensagem para usuário e senha). */
export const MSG_ADMIN_CREDENCIAL = "Usuário ou senha inválidos.";
/** Tentativas erradas demais do mesmo IP. */
export const MSG_ADMIN_TENTATIVAS = "Muitas tentativas. Tente de novo em 1 minuto.";
/** Rota do admin sem o cookie do admin (ou com um token do produto). */
export const MSG_ADMIN_LOGIN = "Faça login como admin.";

/** Nomes próprios criados pelo admin (pacotes e usuários de teste). */
export const ADMIN_NAME_REGEX = /^[a-z][a-z0-9_]{2,29}$/;

const texto = (campo: string, max: number) =>
  z
    .string({ required_error: `${campo} é obrigatório`, invalid_type_error: `${campo} precisa ser um texto` })
    .min(1, `${campo} é obrigatório`)
    .max(max, `${campo} pode ter no máximo ${max} caracteres`);

/** Corpo de `POST /api/admin/login`. */
export const adminLoginSchema = z
  .object({
    usuario: texto("usuario", 64),
    senha: texto("senha", 128),
  })
  .strict();
export type AdminLogin = z.infer<typeof adminLoginSchema>;

/** Resposta do login e de `GET /api/admin/me`. */
export const adminMeSchema = z.object({
  usuario: z.literal("admin"),
  /** Quando o login do admin vence, em hora real (8 h depois do login, sem renovação). */
  expira_em: z.string().datetime({ offset: true }),
});
export type AdminMe = z.infer<typeof adminMeSchema>;
