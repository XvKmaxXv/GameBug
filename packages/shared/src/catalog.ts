import { z } from "zod";
import { PLANS } from "./subscription-dates";

export const GENRE_IDS = [
  "acao",
  "aventura",
  "rpg",
  "estrategia",
  "corrida",
  "esporte",
  "puzzle",
  "terror",
] as const;
export const PLATFORM_IDS = ["pc", "console", "portatil", "celular"] as const;
export const GAME_ORDERS = [
  "relevancia",
  "menor_preco",
  "maior_preco",
  "nota",
  "lancamento",
  "nome",
] as const;

export const inteiro = (campo: string, min: number, max: number | null, padrao: number) =>
  z.coerce
    .number({ invalid_type_error: `${campo} precisa ser um número inteiro` })
    .int(`${campo} precisa ser um número inteiro`)
    .min(min, `${campo} precisa ser no mínimo ${min}`)
    .max(max ?? Number.MAX_SAFE_INTEGER, max === null ? undefined : `${campo} pode ser no máximo ${max}`)
    .default(padrao);

/** Query de `GET /api/games`. `genero` pode repetir. */
export const gamesQuerySchema = z.object({
  busca: z.string().max(80, "A busca pode ter no máximo 80 caracteres.").optional(),
  genero: z
    .preprocess(
      (v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]),
      z.array(z.enum(GENRE_IDS, { message: "Gênero inexistente." })),
    )
    .optional(),
  plataforma: z.enum(PLATFORM_IDS, { message: "Plataforma inexistente." }).optional(),
  // Vazio (`preco_max=`) é "sem filtro": o z.coerce o transformaria em 0.
  preco_max: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce
        .number({ invalid_type_error: "preco_max precisa ser um número" })
        .min(0, "preco_max vai de 0 a 300")
        .max(300, "preco_max vai de 0 a 300")
        .optional(),
    )
    // Fora do preprocess também, para o OpenAPI mostrar o parâmetro como opcional.
    .optional(),
  plano: z.enum(PLANS, { message: "Plano inexistente." }).optional(),
  ordem: z.enum(GAME_ORDERS, { message: "Ordem desconhecida." }).default("relevancia"),
  pagina: inteiro("pagina", 1, null, 1),
  tamanho: inteiro("tamanho", 1, 48, 12),
});
export type GamesQuery = z.infer<typeof gamesQuerySchema>;

const idNome = z.object({ id: z.string(), nome: z.string() });

/** Resumo de um jogo (listagem, home). Preços em reais. */
export const gameSummarySchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  nome: z.string(),
  generos: z.array(idNome),
  plataformas: z.array(idNome),
  classificacao: z.enum(["L", "10", "12", "14", "16", "18"]),
  preco: z.number(),
  preco_promocional: z.number().nullable(),
  em_promocao: z.boolean(),
  nota: z.number().nullable(),
  total_avaliacoes: z.number().int(),
});
export type GameSummary = z.infer<typeof gameSummarySchema>;

export const gamesPageSchema = z.object({
  itens: z.array(gameSummarySchema),
  pagina: z.number().int(),
  tamanho: z.number().int(),
  total: z.number().int(),
  total_paginas: z.number().int(),
});
export type GamesPage = z.infer<typeof gamesPageSchema>;

export const gameDetailSchema = gameSummarySchema.extend({
  descricao: z.string(),
  lancamento: z.string().datetime({ offset: true }),
  aluguel: z.object({ dias_3: z.number(), dias_7: z.number(), dias_14: z.number() }),
  planos: z.array(z.enum(["basico", "premium"])),
  /** Fim da promoção no relógio da sessão; null sem login ou sem promoção ativa. */
  promocao_termina_em: z.string().datetime({ offset: true }).nullable(),
  destaque: z.boolean(),
  /** Sempre false sem login. */
  na_biblioteca: z.boolean(),
  /** Sempre false sem login (a lista de desejos só existe com sessão). */
  na_lista_desejos: z.boolean(),
  /** Sempre false sem login; true quando a assinatura dá acesso ao jogo. */
  incluso_na_assinatura: z.boolean(),
  /** Aluguel agendado ou ativo do jogo na sessão; null sem login ou sem aluguel. */
  aluguel_atual: z
    .object({
      id: z.string(),
      status: z.enum(["agendado", "ativo"]),
      vence_em: z.string().datetime({ offset: true }),
    })
    .nullable(),
});
export type GameDetail = z.infer<typeof gameDetailSchema>;

export const homeSchema = z.object({
  destaques: z.array(gameSummarySchema),
  em_promocao: z.array(gameSummarySchema),
  mais_bem_avaliados: z.array(gameSummarySchema),
});
export type Home = z.infer<typeof homeSchema>;

export const optionSchema = idNome;
export type Option = z.infer<typeof optionSchema>;

/** Uma avaliação (fixa ou da sessão). */
export const reviewSchema = z.object({
  id: z.string(),
  autor: z.string(),
  nota: z.number().int(),
  comentario: z.string(),
  data: z.string().datetime({ offset: true }),
  /** true para as avaliações feitas na sessão atual. */
  da_sessao: z.boolean(),
});
export type Review = z.infer<typeof reviewSchema>;

export const reviewsPageSchema = z.object({
  itens: z.array(reviewSchema),
  pagina: z.number().int(),
  tamanho: z.number().int(),
  total: z.number().int(),
  total_paginas: z.number().int(),
});
export type ReviewsPage = z.infer<typeof reviewsPageSchema>;

export const reviewsQuerySchema = z.object({
  pagina: z.coerce
    .number({ invalid_type_error: "pagina precisa ser um número inteiro" })
    .int("pagina precisa ser um número inteiro")
    .min(1, "pagina começa em 1")
    .default(1),
  tamanho: z.coerce
    .number({ invalid_type_error: "tamanho precisa ser um número inteiro" })
    .int("tamanho precisa ser um número inteiro")
    .min(1, "tamanho vai de 1 a 48")
    .max(48, "tamanho vai de 1 a 48")
    .default(5),
});

/** Corpo de `POST /api/games/{id}/reviews`. */
export const createReviewSchema = z.object({
  nota: z
    .number({
      required_error: "nota é obrigatória",
      invalid_type_error: "nota precisa ser um número inteiro de 1 a 5",
    })
    .int("nota precisa ser um número inteiro de 1 a 5")
    .min(1, "nota precisa ser um número inteiro de 1 a 5")
    .max(5, "nota precisa ser um número inteiro de 1 a 5"),
  comentario: z
    .string({
      required_error: "comentario é obrigatório",
      invalid_type_error: "comentario precisa ser um texto",
    })
    .trim()
    .min(1, "O comentário não pode ficar vazio.")
    .max(500, "O comentário pode ter no máximo 500 caracteres."),
});
export type CreateReview = z.infer<typeof createReviewSchema>;
