import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { mensagensPtBr } from "../../src/common/zod-pt-br";

/** Mensagens de um parse (o mapa pt-BR fica como o global, igual na API). */
const mensagens = (schema: z.ZodTypeAny, valor: unknown) => {
  const r = schema.safeParse(valor);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("mensagens padrão do Zod em pt-BR", () => {
  beforeAll(() => z.setErrorMap(mensagensPtBr));
  afterAll(() => z.setErrorMap(z.defaultErrorMap));

  it.each<[string, z.ZodTypeAny, unknown, string]>([
    ["obrigatório", z.object({ a: z.string() }), {}, "Campo obrigatório."],
    ["tipo texto", z.string(), 1, "Tipo inválido: esperado texto."],
    ["tipo número", z.number(), "1", "Tipo inválido: esperado número."],
    ["NaN", z.coerce.number(), "abc", "Tipo inválido: esperado número."],
    ["inteiro", z.number().int(), 1.5, "Precisa ser um número inteiro."],
    ["booleano", z.boolean(), "sim", "Tipo inválido: esperado true ou false."],
    ["objeto", z.object({}), "x", "Tipo inválido: esperado objeto."],
    ["lista", z.array(z.string()), {}, "Tipo inválido: esperado lista."],
    ["nulo", z.string(), null, "Tipo inválido: esperado texto."],
    ["texto curto", z.string().min(2), "a", "Precisa ter no mínimo 2 caracteres."],
    ["texto longo", z.string().max(2), "abc", "Pode ter no máximo 2 caracteres."],
    ["tamanho exato", z.string().length(2), "a", "Precisa ter exatamente 2 caracteres."],
    ["número baixo", z.number().min(1), 0, "Precisa ser no mínimo 1."],
    ["número alto", z.number().max(1), 2, "Pode ser no máximo 1."],
    ["positivo", z.number().positive(), 0, "Precisa ser maior que 0."],
    ["negativo", z.number().negative(), 0, "Precisa ser menor que 0."],
    ["lista curta", z.array(z.string()).min(1), [], "Precisa ter no mínimo 1 item(ns)."],
    ["lista longa", z.array(z.string()).max(1), ["a", "b"], "Pode ter no máximo 1 item(ns)."],
    ["e-mail", z.string().email(), "x", "E-mail inválido."],
    ["data e hora", z.string().datetime(), "x", "Data e hora inválida."],
    ["formato", z.string().regex(/^a$/), "b", "Formato inválido."],
    ["enum", z.enum(["a", "b"]), "c", "Valor inválido. Use: a, b."],
    ["literal", z.literal("a"), "b", 'Valor inválido. Esperado: "a".'],
    ["união", z.union([z.string(), z.number()]), true, "Valor inválido."],
    [
      "discriminador",
      z.discriminatedUnion("t", [z.object({ t: z.literal("a") }), z.object({ t: z.literal("b") })]),
      { t: "c" },
      "Valor inválido. Use: a, b.",
    ],
    ["campo a mais", z.object({}).strict(), { x: 1 }, "Campo não reconhecido: x."],
    ["múltiplo", z.number().multipleOf(5), 3, "Precisa ser múltiplo de 5."],
    ["finito", z.number().finite(), Infinity, "Precisa ser um número finito."],
    ["data", z.date(), new Date("x"), "Data inválida."],
    ["refine sem mensagem", z.string().refine(() => false), "a", "Valor inválido."],
  ])("%s", (_caso, schema, valor, esperado) => {
    expect(mensagens(schema, valor)).toEqual([esperado]);
  });

  it("mensagem do próprio schema continua valendo", () => {
    expect(mensagens(z.string({ invalid_type_error: "Minha." }).min(2, "Curta."), 1)).toEqual(["Minha."]);
    expect(mensagens(z.string().min(2, "Curta."), "a")).toEqual(["Curta."]);
    expect(mensagens(z.enum(["a"], { message: "Inexistente." }), "b")).toEqual(["Inexistente."]);
  });
});
