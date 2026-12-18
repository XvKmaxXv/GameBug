// Parte do módulo de bugs, mas sem desvio: só os tokens de injeção. Os desvios PROPOSITAIS (gabarito do
// treino de QA) estão nos outros arquivos do módulo e nas rotas que os aplicam.
import type { PackName } from "./packs";

/** Tokens de injeção do catálogo e dos pacotes (os testes podem substituí-los). */
export const BUG_CATALOG = Symbol("BUG_CATALOG");
export const BUG_PACKS = Symbol("BUG_PACKS");

export type BugPacks = Readonly<Record<PackName, readonly string[]>>;
