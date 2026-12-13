import type { CookieOptions, Request, Response } from "express";

/** Cookie do login do admin, enviado só para /api/admin. */
export const ADMIN_COOKIE = "gb_admin";
/** Validade do login do admin: 8 horas em hora real, sem renovação. */
export const ADMIN_TOKEN_MS = 8 * 3_600_000;

/** Origem https: o nginx repassa o protocolo do navegador no `X-Forwarded-Proto`. */
function isHttps(req: Request): boolean {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}

function options(req: Request): CookieOptions {
  return { httpOnly: true, sameSite: "strict", secure: isHttps(req), path: "/api/admin" };
}

export function setAdminCookie(res: Response, req: Request, token: string): void {
  res.cookie(ADMIN_COOKIE, token, { ...options(req), maxAge: ADMIN_TOKEN_MS });
}

export function clearAdminCookie(res: Response, req: Request): void {
  res.clearCookie(ADMIN_COOKIE, options(req));
}

/** Token do admin: só o cookie. O `Authorization` é ignorado (é o cabeçalho dos usuários de teste). */
export function adminTokenFrom(req: Request): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[ADMIN_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
