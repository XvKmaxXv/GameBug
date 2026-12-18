import {
  cheapestPlanFor,
  createSubscriptionSchema,
  nextChargeDay,
  pendingLastDay,
  periodDays,
  prorate,
  remainingDays,
  subscriptionCardSchema,
} from "@gamebug/shared";
import { describe, expect, it } from "vitest";

describe("datas da assinatura", () => {
  it("pendingLastDay é o 7º dia da pendência, contando o primeiro", () => {
    expect(pendingLastDay("2027-01-10")).toBe("2027-01-16");
    expect(pendingLastDay("2027-02-25")).toBe("2027-03-03");
  });

  it("nextChargeDay ajusta ao último dia do mês e volta à âncora", () => {
    expect(nextChargeDay("2027-01-31", 31)).toBe("2027-02-28");
    expect(nextChargeDay("2027-02-28", 31)).toBe("2027-03-31");
    expect(nextChargeDay("2028-01-31", 31)).toBe("2028-02-29");
    expect(nextChargeDay("2026-12-15", 15)).toBe("2027-01-15");
    expect(nextChargeDay("2027-03-31", 31)).toBe("2027-04-30");
  });

  it("conta dias do período e restantes (contando hoje)", () => {
    expect(periodDays("2027-01-31", "2027-02-28")).toBe(28);
    expect(remainingDays("2027-02-27", "2027-02-28")).toBe(1);
  });

  it("prorate arredonda meio centavo para cima", () => {
    expect(prorate(2000, 10, 30)).toBe(667);
    expect(prorate(2000, 1, 30)).toBe(67);
    expect(prorate(2000, 30, 30)).toBe(2000);
    expect(prorate(1, 1, 2)).toBe(1);
  });

  it("cheapestPlanFor escolhe o menor plano que inclui o jogo", () => {
    expect(cheapestPlanFor(["basico", "premium"])).toBe("basico");
    expect(cheapestPlanFor(["premium"])).toBe("premium");
    expect(cheapestPlanFor([])).toBeNull();
  });
});

describe("schemas da assinatura", () => {
  const cartao = { numero: "4000 0000 0000 0341", nome: "Maria Silva", validade: "12/40", cvv: "123" };

  it("recusa plano inválido e teste_gratis não booleano", () => {
    const plano = createSubscriptionSchema.safeParse({ plano: "gold", teste_gratis: false, cartao });
    expect(plano.success).toBe(false);
    if (!plano.success) expect(plano.error.issues[0]?.message).toBe("Escolha o plano basico ou premium.");
    expect(createSubscriptionSchema.safeParse({ plano: "basico", teste_gratis: "sim", cartao }).success).toBe(
      false,
    );
    expect(createSubscriptionSchema.safeParse({ plano: "basico", teste_gratis: true, cartao }).success).toBe(
      true,
    );
  });

  it("subscriptionCardSchema aceita o cartão mágico 0341", () => {
    expect(subscriptionCardSchema.safeParse(cartao).success).toBe(true);
  });
});
