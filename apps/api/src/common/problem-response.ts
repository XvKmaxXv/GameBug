import type { Response } from "express";
import { PROBLEM_TITLES } from "./problem-details.filter";

/** Problem Details escrito direto na resposta, para quem roda fora dos filtros de exceção do Nest (middlewares). */
export function sendProblem(
  res: Response,
  status: number,
  detail: string,
  extra: Record<string, unknown> = {},
): void {
  const body = { type: "about:blank", title: PROBLEM_TITLES[status], status, detail, ...extra };
  res.status(status).type("application/problem+json").send(JSON.stringify(body));
}
