import { ISENTOS, OPENAPI, underPrefix } from "../common/request-path";
import type { Area } from "./areas";

/** Rota do produto que não marca área: o site a chama em toda página. */
export const NAO_MARCA = "nao_marca";

/** As chamadas que o site faz em toda página (só no GET). */
const NAO_MARCADORAS: readonly (readonly [method: string, path: string])[] = [
  ["GET", "/api/auth/me"],
  ["GET", "/api/session/flags"],
  ["GET", "/api/cart"],
  ["GET", "/api/notifications"],
  ["GET", "/api/notifications/stream"],
];

/** Rotas de uma área por método e caminho exato (`[^/]+` é um segmento qualquer). */
const EXATAS: readonly (readonly [method: string, path: RegExp, area: Area])[] = [
  ["POST", /^\/api\/auth\/(login|refresh|logout|register|confirm|confirm\/resend)$/, "autenticacao"],
  ["POST", /^\/api\/auth\/password\/(forgot|reset)$/, "autenticacao"],
  ["POST", /^\/api\/cart\/items$/, "checkout"],
  ["PATCH", /^\/api\/cart\/items\/[^/]+$/, "checkout"],
  ["DELETE", /^\/api\/cart\/items\/[^/]+$/, "checkout"],
  ["POST", /^\/api\/cart\/coupon$/, "checkout"],
  ["DELETE", /^\/api\/cart\/coupon$/, "checkout"],
  ["POST", /^\/api\/checkout$/, "checkout"],
  ["GET", /^\/api\/library$/, "checkout"],
  ["POST", /^\/api\/library\/[^/]+\/play$/, "checkout"],
  ["POST", /^\/api\/notifications\/read-all$/, "notificacoes"],
  ["POST", /^\/api\/notifications\/[^/]+\/read$/, "notificacoes"],
  ["GET", /^\/api\/home$/, "catalogo"],
  ["GET", /^\/api\/genres$/, "catalogo"],
  ["GET", /^\/api\/platforms$/, "catalogo"],
];

/** Prefixos de uma área, com qualquer método (o prefixo e tudo abaixo dele). */
const PREFIXOS: readonly (readonly [prefix: string, area: Area])[] = [
  ["/api/inbox", "autenticacao"],
  ["/api/orders", "checkout"],
  ["/api/plans", "subscription"],
  ["/api/subscription", "subscription"],
  ["/api/rentals", "rental"],
  ["/api/profile", "profile"],
  ["/api/wishlist", "profile"],
  ["/api/games", "catalogo"],
];

/**
 * Área exercitada por uma requisição (o mapa fica só aqui). `path` já normalizado (`requestPath`).
 * `NAO_MARCA`: rota do produto que não marca área. `null`: fora do produto (ferramentas de teste, admin,
 * saúde, documentação, rota inexistente), que não conta nem para `incidentes`.
 */
export function areaOf(method: string, path: string): Area | typeof NAO_MARCA | null {
  if (OPENAPI.includes(path) || ISENTOS.some((p) => underPrefix(path, p))) return null;
  if (NAO_MARCADORAS.some(([m, p]) => m === method && p === path)) return NAO_MARCA;
  const exata = EXATAS.find(([m, p]) => m === method && p.test(path));
  if (exata) return exata[2];
  const prefixo = PREFIXOS.find(([p]) => underPrefix(path, p));
  return prefixo ? prefixo[1] : null;
}
