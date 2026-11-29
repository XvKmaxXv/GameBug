// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { BugCatalog } from "./catalog";

/** Quantidade fixa de tokens entregues ao navegador, para o tamanho da lista não revelar nada. */
export const TOKEN_SLOTS = 32;

/** Token opaco de um bug numa sessão: 16 hexadecimais do sha256 de `nonce:código`. */
export function tokenFor(nonce: string, code: string): string {
  return createHash("sha256").update(`${nonce}:${code}`).digest("hex").slice(0, 16);
}

/**
 * Tokens dos bugs de frontend ativos, completados com tokens aleatórios até TOKEN_SLOTS e embaralhados.
 * Sem o nonce e o catálogo, não dá para saber quais tokens são reais.
 */
export function frontendTokens(
  session: { readonly nonce: string; readonly activeBugs: readonly string[] },
  catalog: BugCatalog,
): string[] {
  const reais = session.activeBugs
    .filter((code) => catalog.get(code)?.frontend === true)
    .map((code) => tokenFor(session.nonce, code));
  if (reais.length > TOKEN_SLOTS) {
    throw new Error(`Mais de ${TOKEN_SLOTS} bugs de frontend ativos numa sessão`);
  }
  const tokens = [...reais];
  while (tokens.length < TOKEN_SLOTS) tokens.push(randomBytes(8).toString("hex"));
  for (let i = tokens.length - 1; i >= 1; i--) {
    const j = randomInt(i + 1);
    [tokens[i], tokens[j]] = [tokens[j]!, tokens[i]!];
  }
  return tokens;
}
