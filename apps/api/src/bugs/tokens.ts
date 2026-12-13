// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { PackName } from "./packs";

/** Tokens de injeção do catálogo e dos pacotes (os testes podem substituí-los). */
export const BUG_CATALOG = Symbol("BUG_CATALOG");
export const BUG_PACKS = Symbol("BUG_PACKS");

export type BugPacks = Readonly<Record<PackName, readonly string[]>>;
