import type {
  Charge,
  ChangePlan,
  CreateSubscription,
  PlanInfo,
  Subscription,
  SubscriptionCard,
  SubscriptionResult,
} from "@gamebug/shared";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError, apiFetch, apiPost } from "@/api/client";
import { LIBRARY_GAME_KEY, LIBRARY_KEY } from "@/commerce/api";

export const PLANS_KEY = ["plans"] as const;
export const SUBSCRIPTION_KEY = ["subscription"] as const;
export const CHARGES_KEY = ["subscription-charges"] as const;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const fetchPlans = () => apiFetch<PlanInfo[]>("/plans");

/** A assinatura atual; quem nunca assinou recebe 404, que aqui vira `null`. */
export async function fetchSubscription(): Promise<Subscription | null> {
  try {
    return await apiFetch<Subscription>("/subscription");
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const subscribe = (body: CreateSubscription) => apiPost<SubscriptionResult>("/subscription", body);
export const changePlan = (body: ChangePlan) =>
  apiFetch<SubscriptionResult>("/subscription", json("PATCH", body));
export const cancelSubscription = () => apiFetch<Subscription>("/subscription", { method: "DELETE" });
export const reactivate = () => apiPost<Subscription>("/subscription/reactivate");
export const updateCard = (cartao: SubscriptionCard) =>
  apiFetch<SubscriptionResult>("/subscription/card", json("PUT", { cartao }));
export const retryCharge = () => apiPost<SubscriptionResult>("/subscription/retry");
export const fetchCharges = () => apiFetch<Charge[]>("/subscription/charges");

/** Depois de toda mutação: assinatura, cobranças, planos, biblioteca e detalhe de jogo são lidos de novo. */
export function invalidateSubscriptionData(client: QueryClient): Promise<unknown> {
  return Promise.all(
    [SUBSCRIPTION_KEY, CHARGES_KEY, PLANS_KEY, LIBRARY_KEY, LIBRARY_GAME_KEY].map((queryKey) =>
      client.invalidateQueries({ queryKey }),
    ),
  );
}
