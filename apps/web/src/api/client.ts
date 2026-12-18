import type { ProblemDetails, UnavailableMotivo } from "@gamebug/shared";

/** Problem Details da API, com o campo extra `motivo` dos 503 de incidente. */
export type ApiProblem = ProblemDetails & { motivo?: UnavailableMotivo };

export type { ProblemDetails };

/** Erro de uma chamada à API, com o Problem Details (RFC 9457) devolvido pelo servidor. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ApiProblem;

  constructor(status: number, problem: ApiProblem) {
    super(problem.detail || problem.title);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

/**
 * Sem resposta do servidor: a conexão caiu (`TypeError` do `fetch`) ou o proxy respondeu 502. A ação pode
 * ter sido gravada ou não; quem trata decide se relê os dados antes de tentar de novo.
 */
export class NetworkError extends Error {
  constructor() {
    super("Sem resposta do servidor.");
    this.name = "NetworkError";
  }
}

/** Disparado quando a sessão acabou e a renovação não foi possível. */
export const SESSION_EXPIRED_EVENT = "gb:sessao-expirada";

/** Disparado num 503 de site fora do ar ou em manutenção (o `motivo` do Problem Details decide). */
export const UNAVAILABLE_EVENT = "gb:indisponivel";

/** Evento com o `agora` da sessão (ISO 8601) que veio numa resposta de `/auth/me` ou do carrinho. */
export const CLOCK_EVENT = "gb:relogio";

/** O `agora` da sessão numa resposta que o traz: `/auth/me` (`sessao.agora`) e o carrinho (`agora`). */
function agoraDaResposta(path: string, body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const valor =
    path === "/auth/me"
      ? (body as { sessao?: { agora?: unknown } }).sessao?.agora
      : path === "/cart" || path.startsWith("/cart/")
        ? (body as { agora?: unknown }).agora
        : undefined;
  return typeof valor === "string" ? valor : null;
}

export interface UnavailableDetail {
  readonly motivo: Extract<UnavailableMotivo, "fora_do_ar" | "manutencao">;
  readonly detail: string;
  /** Segundos do cabeçalho `Retry-After` (0 se ausente ou inválido). */
  readonly retryAfter: number;
}

const BASE = "/api";

/** Rotas em que um 401 é a resposta final: não faz sentido renovar o token. */
const SEM_RENOVACAO = [
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/register",
  "/auth/confirm",
  "/auth/password",
];

function isProblem(value: unknown): value is ApiProblem {
  return typeof value === "object" && value !== null && "status" in value && "title" in value;
}

/** Faz a chamada. Sem resposta (ou 502 do proxy) vira `NetworkError`. */
async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      credentials: init?.credentials ?? "include",
      headers: { Accept: "application/json", ...init?.headers },
    });
  } catch (e) {
    if (e instanceof TypeError) throw new NetworkError();
    throw e;
  }
  if (response.status === 502) throw new NetworkError();
  return response;
}

let renovando: Promise<Response> | null = null;

/** Uma renovação por vez: chamadas simultâneas esperam a mesma resposta. */
function renovar(): Promise<Response> {
  renovando ??= request("/auth/refresh", { method: "POST" }).finally(() => {
    renovando = null;
  });
  return renovando;
}

/** Segundos do cabeçalho `Retry-After` (0 se ausente ou inválido). */
export function retryAfterSeconds(response: Response): number {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Chama a API na mesma origem (`/api`), enviando cookies. Respostas de erro viram `ApiError`; sem resposta
 * (ou 502), `NetworkError`. Num 401, renova o token uma vez, sem o usuário perceber, e repete a chamada.
 * Se não der, dispara `gb:sessao-expirada`. Uma leitura (GET) é então refeita uma vez sem os cookies da
 * sessão morta: as rotas abertas (home, catálogo) respondem como para um visitante, e as protegidas seguem 401.
 * Um 503 (inclusive da renovação) não derruba a sessão: no site fora do ar ou em manutenção, dispara
 * `gb:indisponivel` e lança o `ApiError`.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response = await request(path, init);

  if (response.status === 401 && !SEM_RENOVACAO.some((p) => path.startsWith(p))) {
    const renovacao = await renovar();
    if (renovacao.ok) response = await request(path, init);
    // A renovação também responde 503 durante a queda: segue como esse 503, sem expirar a sessão.
    else if (renovacao.status === 503) response = renovacao.clone();
    if (response.status === 401) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      if ((init?.method ?? "GET").toUpperCase() === "GET") {
        response = await request(path, { ...init, credentials: "omit" });
      }
    }
  }

  if (response.status === 204) return undefined as T;

  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const problem: ApiProblem = isProblem(body)
      ? body
      : { type: "about:blank", title: response.statusText || "Erro", status: response.status, detail: "" };
    if (response.status === 503 && (problem.motivo === "fora_do_ar" || problem.motivo === "manutencao")) {
      window.dispatchEvent(
        new CustomEvent<UnavailableDetail>(UNAVAILABLE_EVENT, {
          detail: { motivo: problem.motivo, detail: problem.detail, retryAfter: retryAfterSeconds(response) },
        }),
      );
    }
    throw new ApiError(response.status, problem);
  }
  const agora = agoraDaResposta(path, body);
  // Depois desta resposta: uma releitura disparada pelo aviso não cancela a consulta que o trouxe.
  if (agora)
    setTimeout(() => window.dispatchEvent(new CustomEvent<string>(CLOCK_EVENT, { detail: agora })), 0);
  return body as T;
}

/** POST com corpo JSON. */
export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
