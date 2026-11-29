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

const BASE = "/api";

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === "object" && value !== null && "status" in value && "title" in value;
}

/** Chama a API na mesma origem (`/api`), enviando cookies. Respostas de erro viram `ApiError`. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { Accept: "application/json", ...init?.headers },
  });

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
