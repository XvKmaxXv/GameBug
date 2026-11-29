import { z } from "zod";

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

const inteiro = (campo: string, min: number, max: number | null, padrao: number) =>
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
  preco_max: z.coerce
    .number({ invalid_type_error: "preco_max precisa ser um número" })
    .min(0, "preco_max vai de 0 a 300")
    .max(300, "preco_max vai de 0 a 300")
    .optional(),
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
