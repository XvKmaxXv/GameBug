import type { Request } from "express";

const PADRAO = "http://localhost:8080";

/**
 * Origem pública do site, para os links dos e-mails: o cabeçalho Origin (navegador), senão
 * protocolo + Host repassados pelo nginx (X-Forwarded-Proto e Host com a porta). Padrão: localhost:8080.
 */
export function publicOrigin(req: Request): string {
  const origin = req.headers.origin;
  if (typeof origin === "string" && /^https?:\/\/[^/\s]+$/.test(origin)) return origin;
  const host = req.headers.host;
  if (!host || !/^[\w.-]+(:\d+)?$/.test(host)) return PADRAO;
  const forwarded = req.headers["x-forwarded-proto"];
  const proto = forwarded === "https" || forwarded === "http" ? forwarded : req.protocol;
  return `${proto}://${host}`;
}
