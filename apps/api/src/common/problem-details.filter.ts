import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { ProblemDetails } from "@gamebug/shared";
import type { Request, Response } from "express";
import { ZodValidationException } from "nestjs-zod";
import type { ZodError } from "zod";

/** Títulos em pt-BR por status HTTP. */
export const PROBLEM_TITLES: Readonly<Record<number, string>> = {
  400: "Requisição inválida",
  401: "Não autenticado",
  402: "Pagamento recusado",
  403: "Acesso negado",
  404: "Não encontrado",
  405: "Método não permitido",
  409: "Conflito",
  413: "Conteúdo grande demais",
  415: "Tipo de conteúdo não suportado",
  422: "Dados inválidos",
  429: "Muitas requisições",
  500: "Erro interno",
  503: "Serviço indisponível",
};

/** `detail` em pt-BR para os erros 4xx que o express/body-parser lança fora do Nest. */
const CLIENT_ERROR_DETAILS: Readonly<Record<number, string>> = {
  400: "O corpo da requisição não é um JSON válido.",
  413: "O corpo da requisição é grande demais.",
  415: "Tipo de conteúdo ou charset não suportado.",
};

/** Erro do pacote `http-errors` (body-parser) com status 4xx seguro de expor. */
function exposedClientStatus(exception: unknown): number | undefined {
  if (typeof exception !== "object" || exception === null) return undefined;
  const e = exception as { status?: unknown; statusCode?: unknown; expose?: unknown };
  const status = typeof e.status === "number" ? e.status : e.statusCode;
  return e.expose === true && typeof status === "number" && status >= 400 && status < 500
    ? status
    : undefined;
}

const titleFor = (status: number) => PROBLEM_TITLES[status] ?? (status >= 500 ? "Erro interno" : "Erro");

/** Membros extras do Problem Details (RFC 9457, seção 3.2), como o `carrinho` do 409 de preço mudado. */
export type ProblemExtensions = Readonly<Record<string, unknown>>;

/** Membros que uma extensão não pode sobrescrever. */
const RESERVED = new Set(["type", "title", "status", "detail", "errors"]);

/** Exceção com `detail` em pt-BR (e opcionalmente a lista de erros de validação e extensões). */
export class ProblemException extends HttpException {
  constructor(
    status: number,
    detail: string,
    errors?: ProblemDetails["errors"],
    extensions?: ProblemExtensions,
  ) {
    super({ detail, errors, extensions }, status);
  }
}

function extensionsOf(body: unknown): ProblemExtensions {
  if (typeof body !== "object" || body === null || !("extensions" in body)) return {};
  const ext = body.extensions;
  if (typeof ext !== "object" || ext === null) return {};
  return Object.fromEntries(Object.entries(ext).filter(([k]) => !RESERVED.has(k)));
}

function zodErrors(error: ZodError): NonNullable<ProblemDetails["errors"]> {
  return error.issues.map((i) => ({ campo: i.path.join(".") || "(corpo)", mensagem: i.message }));
}

function detailOf(exception: HttpException, req: Request): string {
  const status = exception.getStatus();
  const body = exception.getResponse();
  if (typeof body === "object" && body !== null && "detail" in body && typeof body.detail === "string") {
    return body.detail;
  }
  // Rota não encontrada pelo roteador do Nest ("Cannot GET /x").
  if (status === 404 && /^Cannot \w+ /.test(exception.message)) {
    return `Rota não encontrada: ${req.method} ${req.path}.`;
  }
  // JSON malformado no corpo (body-parser).
  if (status === 400 && exception.cause instanceof SyntaxError) {
    return "O corpo da requisição não é um JSON válido.";
  }
  if (status === 400 && /JSON/i.test(exception.message)) {
    return "O corpo da requisição não é um JSON válido.";
  }
  // As mensagens padrão do Nest são em inglês; nesse caso usa o título em pt-BR.
  return `${titleFor(status)}.`;
}

/** Converte qualquer erro em `application/problem+json` (RFC 9457), com textos em pt-BR. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger("ProblemDetails");

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    let problem: ProblemDetails & ProblemExtensions;
    if (exception instanceof ZodValidationException) {
      problem = {
        type: "about:blank",
        title: titleFor(422),
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        detail: "Os dados enviados são inválidos.",
        errors: zodErrors(exception.getZodError() as ZodError),
      };
    } else if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const errors =
        typeof body === "object" && body !== null && "errors" in body && Array.isArray(body.errors)
          ? (body.errors as NonNullable<ProblemDetails["errors"]>)
          : undefined;
      problem = {
        type: "about:blank",
        title: titleFor(status),
        status,
        detail: detailOf(exception, req),
        ...(errors ? { errors } : {}),
        ...extensionsOf(body),
      };
    } else if (exposedClientStatus(exception) !== undefined) {
      const status = exposedClientStatus(exception)!;
      problem = {
        type: "about:blank",
        title: titleFor(status),
        status,
        detail: CLIENT_ERROR_DETAILS[status] ?? `${titleFor(status)}.`,
      };
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      problem = {
        type: "about:blank",
        title: titleFor(500),
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        detail: "Ocorreu um erro inesperado. Tente novamente mais tarde.",
      };
    }

    res.status(problem.status).type("application/problem+json").send(JSON.stringify(problem));
  }
}
