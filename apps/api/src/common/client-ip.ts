import type { Request } from "express";

/**
 * IP do cliente para os limites: o `req.ip` (já resolvido pelo `trust proxy`) ou, sem ele, o endereço do
 * socket. Sem a reserva, todo cliente sem `req.ip` caía no mesmo balde ("") e dividia o mesmo limite.
 */
export function clientIp(req: Request): string {
  return req.ip ?? req.socket?.remoteAddress ?? "desconhecido";
}
