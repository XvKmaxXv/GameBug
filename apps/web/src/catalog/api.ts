import type { CreateReview, GameDetail, GamesPage, Home, Option, Review, ReviewsPage } from "@gamebug/shared";
import { apiFetch, apiPost } from "@/api/client";

/** Parâmetros da listagem como aparecem na URL da tela e na API. */
export interface GamesParams {
  busca?: string;
  genero?: string[];
  plataforma?: string;
  plano?: string;
  preco_max?: number;
  ordem?: string;
  pagina?: number;
  tamanho?: number;
}

export function gamesQueryString(p: GamesParams): string {
  const q = new URLSearchParams();
  if (p.busca) q.set("busca", p.busca);
  for (const g of p.genero ?? []) q.append("genero", g);
  if (p.plataforma) q.set("plataforma", p.plataforma);
  if (p.plano) q.set("plano", p.plano);
  if (p.preco_max !== undefined) q.set("preco_max", String(p.preco_max));
  if (p.ordem && p.ordem !== "relevancia") q.set("ordem", p.ordem);
  if (p.pagina !== undefined) q.set("pagina", String(p.pagina));
  if (p.tamanho !== undefined) q.set("tamanho", String(p.tamanho));
  return q.toString();
}

export const fetchGames = (p: GamesParams) => apiFetch<GamesPage>(`/games?${gamesQueryString(p)}`);
export const fetchGame = (idOrSlug: string) => apiFetch<GameDetail>(`/games/${encodeURIComponent(idOrSlug)}`);
export const fetchHome = () => apiFetch<Home>("/home");
export const fetchGenres = () => apiFetch<Option[]>("/genres");
export const fetchPlatforms = () => apiFetch<Option[]>("/platforms");
export const fetchReviews = (idOrSlug: string, pagina: number) =>
  apiFetch<ReviewsPage>(`/games/${encodeURIComponent(idOrSlug)}/reviews?pagina=${pagina}`);
export const postReview = (idOrSlug: string, body: CreateReview) =>
  apiPost<Review>(`/games/${encodeURIComponent(idOrSlug)}/reviews`, body);
