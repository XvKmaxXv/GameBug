// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import { createHash, randomBytes } from "node:crypto";
import type { Env } from "../config/env";

/** Seed nova: 8 caracteres hexadecimais. */
export function newSeed(): string {
  return randomBytes(4).toString("hex");
}

const seedToInt = (s: string): number => createHash("sha256").update(s).digest().readUInt32BE(0);

/** PRNG mulberry32. O algoritmo é fixo: mudar isto muda o sorteio de todas as seeds. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sorteia `n` códigos de forma determinística: a mesma seed sempre gera o mesmo resultado,
 * em qualquer máquina, independente da ordem de `codes`. Devolve a lista ordenada.
 */
export function draw(seed: string, codes: readonly string[], n: number): string[] {
  const arr = [...codes].sort();
  const rng = mulberry32(seedToInt(seed));
  for (let i = arr.length - 1; i >= 1; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr.slice(0, Math.max(0, Math.min(n, arr.length))).sort();
}

/** Número em [0, 1) determinístico por seed, chave e contador (para bugs intermitentes). */
export function roll(seed: string, key: string, counter: number): number {
  return createHash("sha256").update(`${seed}:${key}:${counter}`).digest().readUInt32BE(0) / 2 ** 32;
}

export function isActive(
  session: { readonly activeBugs: readonly string[] },
  code: string,
  env: Pick<Env, "BUGS_ENABLED">,
): boolean {
  return env.BUGS_ENABLED && session.activeBugs.includes(code);
}
