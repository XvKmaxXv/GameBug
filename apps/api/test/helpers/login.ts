import { decodeJwt } from "jose";
import request from "supertest";
import { expect } from "vitest";

export const SENHA_TESTE = "gamebug123";

type Server = Parameters<typeof request>[0];

/** Pares `nome=valor` dos Set-Cookie de uma resposta (sem os cookies apagados), prontos para o cabeçalho Cookie. */
export function cookiePairs(r: request.Response): string[] {
  const raw = r.headers["set-cookie"] as unknown as string[] | string | undefined;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.map((c) => c.split(";")[0]!).filter((c) => !c.endsWith("="));
}

export interface LoggedIn {
  readonly accessToken: string;
  /** Pares `gb_access=...` e `gb_refresh=...`. */
  readonly cookies: string[];
  readonly sessionId: string;
}

/** Login de verdade pela API (falha o teste se não der 200). */
export async function login(
  server: Server,
  usuario: string,
  opts: { senha?: string; seed?: string } = {},
): Promise<LoggedIn> {
  const r = await request(server)
    .post("/api/auth/login")
    .send({ usuario, senha: opts.senha ?? SENHA_TESTE, ...(opts.seed ? { seed: opts.seed } : {}) });
  expect(r.status, `login de ${usuario}: ${r.text}`).toBe(200);
  const accessToken = r.body.access_token as string;
  return { accessToken, cookies: cookiePairs(r), sessionId: decodeJwt(accessToken)["sid"] as string };
}

/** Cookie só com o token de renovação. */
export function refreshCookie(l: { cookies: string[] }): string {
  return l.cookies.find((c) => c.startsWith("gb_refresh="))!;
}

/** Renova pela API e devolve o novo par (ou a resposta crua, se não for 200). */
export async function refresh(
  server: Server,
  l: { cookies: string[] },
): Promise<{ r: request.Response; next?: LoggedIn }> {
  const r = await request(server).post("/api/auth/refresh").set("Cookie", refreshCookie(l));
  if (r.status !== 200) return { r };
  const accessToken = r.body.access_token as string;
  return {
    r,
    next: { accessToken, cookies: cookiePairs(r), sessionId: decodeJwt(accessToken)["sid"] as string },
  };
}
