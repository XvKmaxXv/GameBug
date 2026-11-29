// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugCatalog } from "./catalog";

export type PackName = "checkout" | "rental" | "subscription" | "visual" | "slow" | "flaky";

/** Pacotes fixos de bugs dos usuários de teste. Vazios na Etapa 0. */
export const PACKS: Readonly<Record<PackName, readonly string[]>> = {
  checkout: [],
  rental: [],
  subscription: [],
  visual: [],
  slow: [],
  flaky: [],
};

/** Lança Error se algum pacote citar um código que não existe no catálogo. */
export function validatePacks(
  catalog: BugCatalog,
  packs: Readonly<Record<string, readonly string[]>> = PACKS,
): void {
  const problemas: string[] = [];
  for (const [nome, codes] of Object.entries(packs)) {
    for (const code of codes) {
      if (!catalog.get(code)) problemas.push(`${nome}: ${code}`);
    }
  }
  if (problemas.length > 0) {
    throw new Error(`Pacotes com códigos inexistentes no catálogo: ${problemas.join(", ")}`);
  }
}
