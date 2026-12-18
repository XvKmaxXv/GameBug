import { type ZodErrorMap, ZodIssueCode, ZodParsedType } from "zod";

/** Nome em pt-BR de cada tipo que o Zod espera ou recebe. */
const TIPOS: Partial<Record<ZodParsedType, string>> = {
  string: "texto",
  number: "número",
  nan: "número",
  integer: "número inteiro",
  float: "número",
  bigint: "número inteiro",
  boolean: "true ou false",
  date: "data",
  object: "objeto",
  array: "lista",
  null: "nulo",
};

const lista = (valores: readonly unknown[]) => valores.map(String).join(", ");

/**
 * Mensagens padrão do Zod em pt-BR. Vale só onde o schema não tem mensagem própria: as dos schemas
 * (`invalid_type_error`, `.min(n, "...")`, `{ message }`) continuam valendo. A API o liga como mapa
 * global em `configureApp`, para que nenhum 422 saia com "Required" ou "Expected string".
 */
export const mensagensPtBr: ZodErrorMap = (issue) => {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) return { message: "Campo obrigatório." };
      if (issue.expected === ZodParsedType.integer) return { message: "Precisa ser um número inteiro." };
      return { message: `Tipo inválido: esperado ${TIPOS[issue.expected] ?? issue.expected}.` };
    case ZodIssueCode.invalid_literal:
      return { message: `Valor inválido. Esperado: ${JSON.stringify(issue.expected)}.` };
    case ZodIssueCode.unrecognized_keys:
      return {
        message: `${issue.keys.length > 1 ? "Campos não reconhecidos" : "Campo não reconhecido"}: ${lista(issue.keys)}.`,
      };
    case ZodIssueCode.invalid_enum_value:
      return { message: `Valor inválido. Use: ${lista(issue.options)}.` };
    case ZodIssueCode.invalid_union_discriminator:
      return { message: `Valor inválido. Use: ${lista(issue.options)}.` };
    case ZodIssueCode.invalid_date:
      return { message: "Data inválida." };
    case ZodIssueCode.invalid_string:
      if (issue.validation === "email") return { message: "E-mail inválido." };
      if (issue.validation === "datetime") return { message: "Data e hora inválida." };
      if (issue.validation === "date") return { message: "Data inválida." };
      if (issue.validation === "url") return { message: "URL inválida." };
      return { message: "Formato inválido." };
    case ZodIssueCode.too_small:
    case ZodIssueCode.too_big:
      return { message: limite(issue) };
    case ZodIssueCode.not_multiple_of:
      return { message: `Precisa ser múltiplo de ${String(issue.multipleOf)}.` };
    case ZodIssueCode.not_finite:
      return { message: "Precisa ser um número finito." };
    default:
      return { message: "Valor inválido." };
  }
};

type Limite = Extract<Parameters<ZodErrorMap>[0], { code: "too_small" | "too_big" }>;

function limite(issue: Limite): string {
  const valor = issue.code === ZodIssueCode.too_small ? issue.minimum : issue.maximum;
  const n = issue.type === "date" ? new Date(Number(valor)).toISOString() : String(valor);
  const pequeno = issue.code === ZodIssueCode.too_small;
  const unidade =
    issue.type === "string"
      ? " caracteres"
      : issue.type === "array" || issue.type === "set"
        ? " item(ns)"
        : "";
  if (issue.exact) return `Precisa ter exatamente ${n}${unidade}.`;
  if (unidade)
    return pequeno ? `Precisa ter no mínimo ${n}${unidade}.` : `Pode ter no máximo ${n}${unidade}.`;
  if (!issue.inclusive) return pequeno ? `Precisa ser maior que ${n}.` : `Precisa ser menor que ${n}.`;
  if (issue.type === "date") return pequeno ? `Precisa ser a partir de ${n}.` : `Precisa ser até ${n}.`;
  return pequeno ? `Precisa ser no mínimo ${n}.` : `Pode ser no máximo ${n}.`;
}
