import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from "node:crypto";

// Custo do OWASP (Password Storage Cheat Sheet) para scrypt: N=2^14, r=8, p=5 (16 MiB por hash).
// Hashes antigos guardam os próprios parâmetros e continuam valendo; o login os regrava (needsRehash).
const N = 16384;
const R = 8;
const P = 5;
const KEY_LENGTH = 64;

function derive(plain: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(plain, salt, KEY_LENGTH, options, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** Hash de senha com scrypt (sem dependência nativa): `scrypt$N$r$p$<sal>$<hash>` em base64. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(plain, salt, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

/** O hash foi feito com outro custo (ou outro formato) e deve ser regravado no próximo login certo. */
export function needsRehash(stored: string): boolean {
  return !stored.startsWith(`scrypt$${N}$${R}$${P}$`);
}

/** Compara em tempo constante. Formato inválido devolve false, nunca lança. */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts as [string, string, string, string, string, string];
  const options = { N: Number(n), r: Number(r), p: Number(p) };
  if (![options.N, options.r, options.p].every((v) => Number.isInteger(v) && v > 0)) return false;
  const expected = Buffer.from(hashB64, "base64");
  if (expected.length !== KEY_LENGTH) return false;
  try {
    const key = await derive(plain, Buffer.from(saltB64, "base64"), options);
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}
