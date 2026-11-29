/** Configuração de apresentação da sessão (`GET /api/session/flags`): um nonce e 32 tokens opacos. */
export interface PresentationFlags {
  readonly nonce: string;
  readonly tokens: readonly string[];
}

const KEY = "gb_apresentacao";

/** Guarda as flags: o site ainda precisa delas depois que a sessão expira (inclusive após recarregar). */
export function saveFlags(flags: PresentationFlags): void {
  localStorage.setItem(KEY, JSON.stringify({ nonce: flags.nonce, tokens: [...flags.tokens] }));
}

export function loadFlags(): PresentationFlags | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      typeof value === "object" &&
      value !== null &&
      typeof (value as PresentationFlags).nonce === "string" &&
      Array.isArray((value as PresentationFlags).tokens)
    ) {
      return value as PresentationFlags;
    }
  } catch {
    // Valor corrompido: como se não houvesse flags.
  }
  return null;
}

export function clearFlags(): void {
  localStorage.removeItem(KEY);
  localStorage.removeItem(KEY_AVISO);
}

const KEY_AVISO = "gb_aviso_expiracao";

/** Marca que a expiração da sessão destas flags já foi avisada (o aviso aparece uma vez por sessão morta). */
export function markExpiryNotified(): void {
  const flags = loadFlags();
  if (flags) localStorage.setItem(KEY_AVISO, flags.nonce);
}

/** true se a expiração da sessão das flags guardadas já foi avisada. */
export function expiryNotified(): boolean {
  const flags = loadFlags();
  return flags !== null && localStorage.getItem(KEY_AVISO) === flags.nonce;
}

async function sha256Hex16(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

/** true se a variação de apresentação `id` está ligada para a sessão das flags guardadas. */
export async function hasVariant(id: string): Promise<boolean> {
  const flags = loadFlags();
  if (!flags) return false;
  return flags.tokens.includes(await sha256Hex16(`${flags.nonce}:${id}`));
}
