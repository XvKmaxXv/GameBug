import { type ApiProblem, ApiError, NetworkError } from "@/api/client";

/** Disparado num 401 de uma rota do admin (fora o login): o login do admin acabou. */
export const ADMIN_EXPIRED_EVENT = "gb:admin-expirou";

const BASE = "/api/admin";

function isProblem(value: unknown): value is ApiProblem {
  return typeof value === "object" && value !== null && "status" in value && "title" in value;
}

/**
 * Chama a API do admin (`/api/admin`), enviando o cookie `gb_admin`. Sem renovação de token: o login
 * do admin dura 8 h e acaba. Respostas de erro viram `ApiError`; sem resposta (ou 502), `NetworkError`.
 * Um 401 fora de `/login` dispara `gb:admin-expirou`. Um 204 devolve `undefined`.
 */
export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    // `new Headers` aceita objeto, array ou `Headers` (o spread de um `Headers` perderia tudo).
    const headers = new Headers(init?.headers);
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    response = await fetch(`${BASE}${path}`, { ...init, credentials: "include", headers });
  } catch (e) {
    if (e instanceof TypeError) throw new NetworkError();
    throw e;
  }
  if (response.status === 502) throw new NetworkError();
  if (response.status === 204) return undefined as T;

  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/login")) {
      window.dispatchEvent(new Event(ADMIN_EXPIRED_EVENT));
    }
    const problem: ApiProblem = isProblem(body)
      ? body
      : { type: "about:blank", title: response.statusText || "Erro", status: response.status, detail: "" };
    throw new ApiError(response.status, problem);
  }
  return body as T;
}

function comCorpo(method: string, body?: unknown): RequestInit {
  // Sem corpo, sem `Content-Type` (declarar JSON sem corpo é inconsistente).
  if (body === undefined) return { method };
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** POST com corpo JSON. */
export function adminPost<T>(path: string, body?: unknown): Promise<T> {
  return adminFetch<T>(path, comCorpo("POST", body));
}

/** PUT com corpo JSON. */
export function adminPut<T>(path: string, body?: unknown): Promise<T> {
  return adminFetch<T>(path, comCorpo("PUT", body));
}

/** DELETE. */
export function adminDelete<T = void>(path: string): Promise<T> {
  return adminFetch<T>(path, { method: "DELETE" });
}
