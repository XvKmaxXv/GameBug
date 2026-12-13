import type { Request } from "express";

const PADRAO = "http://localhost:8180";

/**
 * Origem pública do site, para os links dos e-mails: o cabeçalho Origin (navegador), senão
 * protocolo (req.protocol, que respeita os saltos confiáveis) + Host repassado pelo nginx (com a porta). Padrão: localhost:8180.
 */
export function publicOrigin(req: Request): string {
  const origin = req.headers.origin;
  if (typeof origin === "string" && /^https?:\/\/[^/\s]+$/.test(origin)) return origin;
  const host = req.headers.host;
  if (!host || !/^[\w.-]+(:\d+)?$/.test(host)) return PADRAO;
  return `${req.protocol}://${host}`;
}
