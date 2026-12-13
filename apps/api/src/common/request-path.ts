import type { Request } from "express";

/**
 * Prefixos fora do produto: nenhum incidente os afeta. O `/api/admin` é o painel do dono, que ignora o
 * produto por completo (incidentes, registro de acesso e áreas).
 */
export const ISENTOS = ["/api/test", "/api/health", "/api/docs", "/api/redoc", "/api/admin"];
/** O documento OpenAPI, isento só nos caminhos exatos. */
export const OPENAPI = ["/api/openapi.json", "/api/openapi.yaml"];

/** Caminho sem a query e sem a barra final, em minúsculas: o roteador do Express não diferencia maiúsculas. */
export function requestPath(req: Request): string {
  const path = (req.originalUrl.split("?")[0] ?? "").toLowerCase();
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** Se o caminho é o prefixo ou está abaixo dele (só no limite do segmento: `/api/healthy` não é `/api/health`). */
export function underPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}
