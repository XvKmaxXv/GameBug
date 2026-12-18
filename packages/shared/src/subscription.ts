import { z } from "zod";
import { cardFields } from "./commerce";
import { PLANS } from "./subscription-dates";

export const SUBSCRIPTION_STATUSES = ["teste", "ativa", "cancelada", "pendente", "encerrada"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

const planoEnum = z.enum(PLANS);
/** Dia de calendário `AAAA-MM-DD` (de Brasília). */
const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const planSchema = z.object({
  id: planoEnum,
  nome: z.string(),
  /** Preço mensal em reais (2 casas). */
  preco: z.number(),
  jogos_inclusos: z.number().int(),
  teste_gratis_dias: z.number().int(),
  /** Só com login. */
  teste_gratis_disponivel: z.boolean().optional(),
  /** Dia de Brasília do relógio da sessão (`AAAA-MM-DD`); só com login. */
  hoje: dia.optional(),
});
export type PlanInfo = z.infer<typeof planSchema>;

export const subscriptionSchema = z.object({
  id: z.string(),
  plano: planoEnum,
  status: z.enum(SUBSCRIPTION_STATUSES),
  iniciada_em: dia,
  teste_ate: dia.nullable(),
  periodo_inicio: dia,
  periodo_fim: dia,
  /** `valor` em reais (2 casas). */
  proxima_cobranca: z.object({ data: dia, valor: z.number(), plano: planoEnum }).nullable(),
  dia_ancora: z.number().int(),
  acesso_ate: dia.nullable(),
  downgrade_para: planoEnum.nullable(),
  pendente_desde: dia.nullable(),
  motivo_recusa: z.string().nullable(),
  encerrada_em: dia.nullable(),
  cartao: z.object({ final: z.string(), validade: z.string() }),
  /** Dia de Brasília do relógio da sessão (`AAAA-MM-DD`). */
  hoje: dia,
});
export type Subscription = z.infer<typeof subscriptionSchema>;

export const chargeSchema = z.object({
  id: z.string(),
  numero: z.string(),
  /** Instante ISO da cobrança (renovação: 00:00 de Brasília do dia de cobrança). */
  data: z.string(),
  tipo: z.enum(["assinatura", "renovacao", "upgrade", "pendencia"]),
  plano: planoEnum,
  /** Em reais (2 casas). */
  valor: z.number(),
  status: z.enum(["aprovada", "recusada"]),
  motivo: z.string().nullable(),
  cartao_final: z.string(),
});
export type Charge = z.infer<typeof chargeSchema>;

/** Cartão da assinatura: as regras e mensagens do checkout, sem parcelas. "Cartão vencido." fica no servidor. */
export const subscriptionCardSchema = z.object(cardFields);
export type SubscriptionCard = z.infer<typeof subscriptionCardSchema>;

const PLANO_MSG = "Escolha o plano basico ou premium.";
const plano = z.enum(PLANS, { errorMap: () => ({ message: PLANO_MSG }) });

export const createSubscriptionSchema = z.object({
  plano,
  teste_gratis: z.boolean({
    required_error: "Informe se quer o teste grátis.",
    invalid_type_error: "teste_gratis precisa ser verdadeiro ou falso.",
  }),
  cartao: subscriptionCardSchema,
});
export type CreateSubscription = z.infer<typeof createSubscriptionSchema>;

export const changePlanSchema = z.object({ plano });
export type ChangePlan = z.infer<typeof changePlanSchema>;

export const updateCardSchema = z.object({ cartao: subscriptionCardSchema });
export type UpdateCard = z.infer<typeof updateCardSchema>;

export const subscriptionResultSchema = z.object({
  assinatura: subscriptionSchema,
  cobranca: chargeSchema.nullable(),
});
export type SubscriptionResult = z.infer<typeof subscriptionResultSchema>;
