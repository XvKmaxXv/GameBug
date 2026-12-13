/** Áreas do site, as mesmas do catálogo de bugs (um teste confere). Cada sessão registra as que exercitou. */
export const AREAS = [
  "autenticacao",
  "catalogo",
  "checkout",
  "incidentes",
  "notificacoes",
  "profile",
  "rental",
  "subscription",
] as const;

export type Area = (typeof AREAS)[number];
