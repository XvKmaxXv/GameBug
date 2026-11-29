import type { CookieOptions, Request, Response } from "express";
import type { Env } from "../config/env";

export const ACCESS_COOKIE = "gb_access";
export const REFRESH_COOKIE = "gb_refresh";

function base(env: Pick<Env, "APP_ENV">, path: string): CookieOptions {
  return { httpOnly: true, sameSite: "strict", secure: env.APP_ENV === "production", path };
}

/** Grava os dois cookies do login: o de acesso vai para toda a API, o de renovação só para /api/auth. */
export function setAuthCookies(
  res: Response,
  tokens: { access: string; refresh: string },
  env: Pick<Env, "APP_ENV">,
): void {
  res.cookie(ACCESS_COOKIE, tokens.access, base(env, "/api"));
  res.cookie(REFRESH_COOKIE, tokens.refresh, base(env, "/api/auth"));
}

export function clearAuthCookies(res: Response, env: Pick<Env, "APP_ENV">): void {
  res.clearCookie(ACCESS_COOKIE, base(env, "/api"));
  res.clearCookie(REFRESH_COOKIE, base(env, "/api/auth"));
}

function cookie(req: Request, name: string): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Token de acesso da requisição: `Authorization: Bearer <token>` bem formado vence; senão, o cookie. */
export function accessTokenFrom(req: Request): string | undefined {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.authorization ?? "");
  return match?.[1] ?? cookie(req, ACCESS_COOKIE);
}

export function refreshTokenFrom(req: Request): string | undefined {
  return cookie(req, REFRESH_COOKIE);
}
