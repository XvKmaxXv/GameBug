import type { Request } from "express";

const PADRAO = "http://localhost:8180";

/** Chave das configurações do Express com a PUBLIC_ORIGIN do ambiente (gravada pelo configureApp). */
export const PUBLIC_ORIGIN_SETTING = "gamebug public origin";

/**
 * Origem pública do site, para os links dos e-mails e das notificações. Com PUBLIC_ORIGIN configurada,
 * é sempre ela: Origin e Host vêm do cliente e podem ser forjados (envenenamento do link de senha).
 * Sem ela (rodando localmente): o cabeçalho Origin (navegador), senão protocolo (req.protocol, que
 * respeita os saltos confiáveis) + Host repassado pelo nginx (com a porta). Padrão: localhost:8180.
 */
export function publicOrigin(req: Request): string {
  const configurada: unknown = req.app.get(PUBLIC_ORIGIN_SETTING);
  if (typeof configurada === "string" && configurada.length > 0) return configurada;
  const origin = req.headers.origin;
  if (typeof origin === "string" && /^https?:\/\/[^/\s]+$/.test(origin)) return origin;
  const host = req.headers.host;
  if (!host || !/^[\w.-]+(:\d+)?$/.test(host)) return PADRAO;
  return `${req.protocol}://${host}`;
}
