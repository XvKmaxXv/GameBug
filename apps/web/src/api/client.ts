import type { ProblemDetails } from "@gamebug/shared";

export type { ProblemDetails };

/** Erro de uma chamada à API, com o Problem Details (RFC 9457) devolvido pelo servidor. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails;

  constructor(status: number, problem: ProblemDetails) {
    super(problem.detail || problem.title);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

/** Disparado quando a sessão acabou e a renovação não foi possível. */
export const SESSION_EXPIRED_EVENT = "gb:sessao-expirada";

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

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === "object" && value !== null && "status" in value && "title" in value;
}

function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${path}`, {
    ...init,
    credentials: init?.credentials ?? "include",
    headers: { Accept: "application/json", ...init?.headers },
  });
}

let renovando: Promise<boolean> | null = null;

/** Uma renovação por vez: chamadas simultâneas esperam a mesma. */
function renovar(): Promise<boolean> {
  renovando ??= request("/auth/refresh", { method: "POST" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      renovando = null;
    });
  return renovando;
}

/**
 * Chama a API na mesma origem (`/api`), enviando cookies. Respostas de erro viram `ApiError`.
 * Num 401, renova o token uma vez, sem o usuário perceber, e repete a chamada. Se não der,
 * dispara `gb:sessao-expirada`. Uma leitura (GET) é então refeita uma vez sem os cookies da sessão
 * morta: as rotas abertas (home, catálogo) respondem como para um visitante, e as protegidas seguem 401.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response = await request(path, init);

  if (response.status === 401 && !SEM_RENOVACAO.some((p) => path.startsWith(p))) {
    if (await renovar()) response = await request(path, init);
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
    const problem: ProblemDetails = isProblem(body)
      ? body
      : { type: "about:blank", title: response.statusText || "Erro", status: response.status, detail: "" };
    throw new ApiError(response.status, problem);
  }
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
