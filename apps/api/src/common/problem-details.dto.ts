import { ApiServiceUnavailableResponse, getSchemaPath } from "@nestjs/swagger";
import { MSG_PAGAMENTO_FORA } from "@gamebug/shared";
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

/**
 * 503 das rotas que cobram (checkout, confirmação do Pix, assinatura, cartão, "Pagar agora" e renovação):
 * é o que elas respondem enquanto um incidente `pagamento_fora` está em andamento.
 */
export function ApiPagamentoForaResponse(): MethodDecorator & ClassDecorator {
  return ApiServiceUnavailableResponse({
    description:
      "Pagamento fora do ar (incidente `pagamento_fora` em andamento): nada é cobrado. " +
      "O `Retry-After` diz em quantos segundos tentar de novo.",
    headers: {
      "Retry-After": {
        description: "Segundos até o fim do incidente.",
        schema: { type: "integer", example: 30 },
      },
    },
    schema: {
      allOf: [
        { $ref: getSchemaPath(ProblemDetailsDto) },
        {
          type: "object",
          required: ["motivo"],
          properties: { motivo: { type: "string", enum: ["pagamento_fora"] } },
        },
      ],
      example: {
        type: "about:blank",
        title: "Serviço indisponível",
        status: 503,
        detail: MSG_PAGAMENTO_FORA,
        motivo: "pagamento_fora",
      },
    },
  });
}
