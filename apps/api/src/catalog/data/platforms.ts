/** Plataformas genéricas do catálogo (sem marcas reais). */
export const PLATFORMS = [
  { id: "pc", nome: "PC" },
  { id: "console", nome: "Console" },
  { id: "portatil", nome: "Portátil" },
  { id: "celular", nome: "Celular" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];
