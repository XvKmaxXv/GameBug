import { t } from "@/i18n/pt-BR";
import { type ApiProblem, ApiError, NetworkError } from "./client";

/** Erros por campo de um 422 (`errors[].campo` → mensagem). */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || !e.problem.errors) return {};
  return Object.fromEntries(e.problem.errors.map((x) => [x.campo, x.mensagem]));
}

/** Mensagem para mostrar num role="alert". */
export function errorMessage(e: unknown): string {
  if (e instanceof NetworkError) return t.conexao.semResposta;
  return e instanceof ApiError ? e.problem.detail || e.message : t.erroGenerico;
}

/** Vale oferecer "Tentar de novo": sem resposta do servidor ou serviço indisponível (503). */
export function isRetryable(e: unknown): boolean {
  return e instanceof NetworkError || (e instanceof ApiError && e.status === 503);
}

/** O erro como Problem Details: o da API ou, sem ele, a mensagem (de conexão ou genérica) com status 0. */
export function problemOf(e: unknown): ApiProblem {
  return e instanceof ApiError
    ? e.problem
    : { type: "about:blank", title: "Erro", status: 0, detail: errorMessage(e) };
}
