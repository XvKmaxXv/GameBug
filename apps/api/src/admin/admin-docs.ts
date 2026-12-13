import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { PROBLEM_TITLES } from "../common/problem-details.filter";

/** Exemplo de Problem Details para o Swagger do admin. */
export const problem = (status: number, detail: string, extra: Record<string, unknown> = {}) => ({
  type: "about:blank",
  title: PROBLEM_TITLES[status],
  status,
  detail,
  ...extra,
});

/** 401 de toda rota do admin protegida pelo AdminGuard. */
export const SEM_LOGIN = {
  description: "Sem o cookie `gb_admin` válido (ausente, vencido, revogado ou um token do produto).",
  type: ProblemDetailsDto,
  example: problem(401, MSG_ADMIN_LOGIN),
};
