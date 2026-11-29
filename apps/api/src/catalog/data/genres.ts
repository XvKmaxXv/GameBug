/** Gêneros do catálogo (ids fixos, usados na URL e na API). */
export const GENRES = [
  { id: "acao", nome: "Ação" },
  { id: "aventura", nome: "Aventura" },
  { id: "rpg", nome: "RPG" },
  { id: "estrategia", nome: "Estratégia" },
  { id: "corrida", nome: "Corrida" },
  { id: "esporte", nome: "Esporte" },
  { id: "puzzle", nome: "Puzzle" },
  { id: "terror", nome: "Terror" },
] as const;

export type GenreId = (typeof GENRES)[number]["id"];
