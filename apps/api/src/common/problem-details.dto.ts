import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/** Formato dos erros (RFC 9457), para documentar as respostas de erro no Swagger. */
export class ProblemDetailsDto extends createZodDto(
  z.object({
    type: z.string().describe("URI do tipo de problema (about:blank quando genérico)"),
    title: z.string().describe("Título curto em pt-BR"),
    status: z.number().int().describe("Status HTTP"),
    detail: z.string().describe("Explicação em pt-BR"),
    errors: z
      .array(z.object({ campo: z.string(), mensagem: z.string() }))
      .optional()
      .describe("Erros de validação, campo a campo"),
  }),
) {}

export const UNAUTHORIZED_EXAMPLE = {
  type: "about:blank",
  title: "Não autenticado",
  status: 401,
  detail: "Sessão expirada ou inválida.",
};
