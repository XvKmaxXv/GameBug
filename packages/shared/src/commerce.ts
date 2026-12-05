import { z } from "zod";

const soDigitos = (v: string) => v.replace(/\D/g, "");

/** CPF com ou sem máscara: 11 dígitos, dígitos verificadores corretos, não todos iguais. */
export function isValidCpf(cpf: string): boolean {
  if (!/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(cpf)) return false;
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/** Número de cartão: espaços ignorados, exatamente 16 dígitos, Luhn. */
export function isValidCardNumber(n: string): boolean {
  const d = n.replace(/ /g, "");
  if (!/^\d{16}$/.test(d)) return false;
  let soma = 0;
  for (let i = 0; i < 16; i++) {
    let x = Number(d[15 - i]);
    if (i % 2 === 1) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    soma += x;
  }
  return soma % 10 === 0;
}

/** Lê `MM/AA` (2 dígitos cada, mês 01-12). `ano` = 2000 + AA. */
export function parseExpiry(v: string): { mes: number; ano: number } | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return null;
  const mes = Number(m[1]);
  if (mes < 1 || mes > 12) return null;
  return { mes, ano: 2000 + Number(m[2]) };
}

/** Brasília é UTC-3 o ano todo (sem horário de verão): meia-noite lá é 03:00 em UTC. */
const BRASILIA_UTC_HORAS = 3;

/** Vale até o último dia do mês, em Brasília: agora < primeiro instante do mês seguinte (00:00 BRT). */
export function isExpiryValid(v: { mes: number; ano: number }, agora: Date): boolean {
  return agora.getTime() < Date.UTC(v.ano, v.mes, 1, BRASILIA_UTC_HORAS);
}

export interface InstallmentOption {
  n: number;
  parcelaCentavos: number;
  primeiraCentavos: number;
}

/** Parcelamento de 1 a 6x, parcela mínima de 1000 centavos (a 1x sempre existe). */
export function installmentOptions(totalCentavos: number): InstallmentOption[] {
  const opcoes: InstallmentOption[] = [];
  for (let n = 1; n <= 6; n++) {
    const parcelaCentavos = Math.floor(totalCentavos / n);
    if (n > 1 && parcelaCentavos < 1000) break;
    opcoes.push({ n, parcelaCentavos, primeiraCentavos: totalCentavos - parcelaCentavos * (n - 1) });
  }
  return opcoes;
}

const texto = (campo: string) =>
  z.string({ required_error: `${campo} é obrigatório`, invalid_type_error: `${campo} precisa ser um texto` });

export const cartItemSchema = z.object({
  jogo_id: z.number().int(),
  slug: z.string(),
  nome: z.string(),
  preco: z.number(),
  preco_promocional: z.number().nullable(),
  em_promocao: z.boolean(),
  preco_vigente: z.number(),
});
export type CartItem = z.infer<typeof cartItemSchema>;

/** Resposta do carrinho. `agora` é `now(session)` em ISO (a tela usa para checar a validade do cartão). */
export const cartSchema = z.object({
  itens: z.array(cartItemSchema),
  quantidade: z.number().int(),
  subtotal: z.number(),
  cupom: z.object({ codigo: z.string(), desconto: z.number() }).nullable(),
  desconto_cupom: z.number(),
  total: z.number(),
  aviso_cupom: z.string().nullable(),
  agora: z.string(),
});
export type Cart = z.infer<typeof cartSchema>;

export const addCartItemSchema = z.object({
  jogo_id: z
    .number({
      required_error: "jogo_id é obrigatório",
      invalid_type_error: "jogo_id precisa ser um número inteiro",
    })
    .int("jogo_id precisa ser um número inteiro"),
});
export type AddCartItem = z.infer<typeof addCartItemSchema>;

export const applyCouponSchema = z.object({
  codigo: texto("codigo")
    .min(1, "Informe o código do cupom.")
    .max(30, "O código do cupom pode ter no máximo 30 caracteres."),
});
export type ApplyCoupon = z.infer<typeof applyCouponSchema>;

const comprador = z.object({
  nome: texto("Nome")
    .trim()
    .min(3, "O nome precisa ter pelo menos 3 caracteres.")
    .max(100, "O nome pode ter no máximo 100 caracteres.")
    .refine((v) => v.split(/\s+/).filter(Boolean).length >= 2, "Informe nome e sobrenome."),
  cpf: texto("CPF").refine(isValidCpf, "CPF inválido."),
  email: texto("E-mail").max(254, "O e-mail pode ter no máximo 254 caracteres.").email("E-mail inválido."),
});

const parcelasMsg = "Parcelas precisa ser um número inteiro de 1 a 6.";
const pagamentoCartao = z.object({
  tipo: z.literal("cartao"),
  numero: texto("Número do cartão").refine(isValidCardNumber, "Número de cartão inválido."),
  nome: texto("Nome no cartão")
    .trim()
    .min(3, "O nome no cartão precisa ter pelo menos 3 caracteres.")
    .max(50, "O nome no cartão pode ter no máximo 50 caracteres."),
  validade: texto("Validade").refine((v) => parseExpiry(v) !== null, "Validade inválida. Use MM/AA."),
  cvv: texto("CVV").regex(/^\d{3}$/, "CVV inválido. Use 3 dígitos."),
  parcelas: z
    .number({ required_error: "Informe as parcelas.", invalid_type_error: parcelasMsg })
    .int(parcelasMsg)
    .min(1, parcelasMsg)
    .max(6, parcelasMsg),
});

/** Corpo de `POST /api/checkout`, discriminado por `pagamento.tipo`. "Cartão vencido." fica no servidor. */
export const checkoutRequestSchema = z.object({
  comprador,
  pagamento: z.discriminatedUnion("tipo", [pagamentoCartao, z.object({ tipo: z.literal("pix") })], {
    errorMap: () => ({ message: "Forma de pagamento inválida." }),
  }),
  total_esperado: z.number({
    required_error: "total_esperado é obrigatório",
    invalid_type_error: "total_esperado precisa ser um número",
  }),
});
export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;

export const ORDER_STATUSES = ["pago", "aguardando_pagamento", "recusado", "expirado"] as const;
const orderStatus = z.enum(ORDER_STATUSES);

export const orderSchema = z.object({
  id: z.string(),
  numero: z.string(),
  criado_em: z.string().datetime({ offset: true }),
  status: orderStatus,
  itens: z.array(
    z.object({
      jogo_id: z.number().int(),
      slug: z.string(),
      nome: z.string(),
      preco_pago: z.number(),
      preco_original: z.number(),
    }),
  ),
  subtotal: z.number(),
  cupom: z.string().nullable(),
  desconto_cupom: z.number(),
  total: z.number(),
  pagamento: z.discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("cartao"), final: z.string(), parcelas: z.number().int() }),
    z.object({
      tipo: z.literal("pix"),
      codigo: z.string(),
      expira_em: z.string().datetime({ offset: true }),
    }),
  ]),
  comprador_email: z.string(),
});
export type Order = z.infer<typeof orderSchema>;

export const orderSummarySchema = z.object({
  id: z.string(),
  numero: z.string(),
  criado_em: z.string().datetime({ offset: true }),
  status: orderStatus,
  quantidade: z.number().int(),
  total: z.number(),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const libraryItemSchema = z.object({
  jogo_id: z.number().int(),
  slug: z.string(),
  nome: z.string(),
  comprado_em: z.string().datetime({ offset: true }),
});
export type LibraryItem = z.infer<typeof libraryItemSchema>;
