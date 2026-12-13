import { z } from "zod";
import { inteiro } from "./catalog";

/** Preferências do perfil, na ordem da tela. */
export const PREFERENCE_KEYS = ["ofertas_email", "avisos", "esconder_18", "perfil_publico"] as const;
export type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

/** Foto de perfil: até 1 MB. */
export const AVATAR_MAX_BYTES = 1_048_576;
/** Teto do corpo de um envio: 10 MB (acima, 413). */
export const UPLOAD_MAX_BYTES = 10_485_760;
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const NOME_EXIBICAO_MIN = 2;
export const NOME_EXIBICAO_MAX = 40;
export const BIO_MAX = 160;

export const NOME_EXIBICAO_INVALIDO = "O nome de exibição precisa ter de 2 a 40 caracteres.";
export const BIO_LONGA = "A bio pode ter no máximo 160 caracteres.";
export const PREFERENCIA_INVALIDA = "A preferência precisa ser true ou false.";
export const PREFERENCIAS_INVALIDAS = "As preferências precisam ser um objeto com valores true ou false.";

const preferencias = z.object({
  ofertas_email: z.boolean(),
  avisos: z.boolean(),
  esconder_18: z.boolean(),
  perfil_publico: z.boolean(),
});

/** Resposta de `GET /api/profile` e `PATCH /api/profile`. */
export const profileSchema = z.object({
  /** Nome de usuário (usuários de teste) ou null (conta do cadastro). */
  usuario: z.string().nullable(),
  /** E-mail da conta do cadastro ou null (usuários de teste). */
  email: z.string().nullable(),
  nome_exibicao: z.string(),
  bio: z.string(),
  tem_avatar: z.boolean(),
  /** Início da sessão. */
  membro_desde: z.string().datetime({ offset: true }),
  preferencias,
  contagem: z.object({
    biblioteca: z.number().int(),
    lista_desejos: z.number().int(),
    pedidos: z.number().int(),
  }),
});
export type Profile = z.infer<typeof profileSchema>;

/**
 * Corpo de `PATCH /api/profile`. Confere o tipo, o máximo do nome (depois do trim) e o da bio.
 * O mínimo do nome (2) fica no serviço, onde o bug de nome curto o desvia.
 */
export const updateProfileSchema = z.object({
  nome_exibicao: z
    .string({ invalid_type_error: NOME_EXIBICAO_INVALIDO })
    .refine((v) => v.trim().length <= NOME_EXIBICAO_MAX, NOME_EXIBICAO_INVALIDO)
    .optional(),
  bio: z
    .string({ invalid_type_error: BIO_LONGA })
    .refine((v) => v.trim().length <= BIO_MAX, BIO_LONGA)
    .optional(),
  preferencias: z
    .object(
      {
        ofertas_email: z.boolean({ invalid_type_error: PREFERENCIA_INVALIDA }).optional(),
        avisos: z.boolean({ invalid_type_error: PREFERENCIA_INVALIDA }).optional(),
        esconder_18: z.boolean({ invalid_type_error: PREFERENCIA_INVALIDA }).optional(),
        perfil_publico: z.boolean({ invalid_type_error: PREFERENCIA_INVALIDA }).optional(),
      },
      { invalid_type_error: PREFERENCIAS_INVALIDAS },
    )
    .optional(),
});
export type UpdateProfile = z.infer<typeof updateProfileSchema>;

/** Linhas por página do histórico da conta. */
export const HISTORY_PAGE_SIZE = 10;
export const HISTORY_ORDERS = ["data", "valor"] as const;
export const HISTORY_DIRECTIONS = ["desc", "asc"] as const;
export const HISTORY_TYPES = ["pedido", "assinatura", "lista_desejos"] as const;

export const ORDEM_HISTORICO_INVALIDA = "Ordem inválida: use data ou valor.";
export const DIRECAO_HISTORICO_INVALIDA = "Direção inválida: use desc ou asc.";

/** Query de `GET /api/profile/history`. */
export const historyQuerySchema = z.object({
  pagina: inteiro("pagina", 1, null, 1),
  ordem: z.enum(HISTORY_ORDERS, { message: ORDEM_HISTORICO_INVALIDA }).default("data"),
  direcao: z.enum(HISTORY_DIRECTIONS, { message: DIRECAO_HISTORICO_INVALIDA }).default("desc"),
});
export type HistoryQuery = z.infer<typeof historyQuerySchema>;

/** Uma linha do histórico. `numero`, `valor` e `status` são null nas adições à lista de desejos. */
export const historyItemSchema = z.object({
  data: z.string().datetime({ offset: true }),
  tipo: z.enum(HISTORY_TYPES),
  numero: z.string().nullable(),
  descricao: z.string(),
  /** Em reais. */
  valor: z.number().nullable(),
  /** Código: pago, aguardando_pagamento, recusado, expirado (pedidos); aprovada, recusada (assinatura). */
  status: z.string().nullable(),
});
export type HistoryItem = z.infer<typeof historyItemSchema>;

export const historyPageSchema = z.object({
  itens: z.array(historyItemSchema),
  pagina: z.number().int(),
  por_pagina: z.number().int(),
  total: z.number().int(),
  total_paginas: z.number().int(),
});
export type HistoryPage = z.infer<typeof historyPageSchema>;
