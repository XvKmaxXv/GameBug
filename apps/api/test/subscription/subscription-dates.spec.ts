import {
  chargeDay,
  cheapestPlanFor,
  createSubscriptionSchema,
  nextChargeDay,
  pendingLastDay,
  periodDays,
  planIncludes,
  planSchema,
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

  it("chargeDay usa a âncora, ou o último dia do mês quando ele é menor", () => {
    expect(chargeDay(2027, 1, 15)).toBe("2027-01-15");
    expect(chargeDay(2027, 2, 31)).toBe("2027-02-28");
    expect(chargeDay(2028, 2, 30)).toBe("2028-02-29");
    expect(chargeDay(2027, 4, 31)).toBe("2027-04-30");
    expect(chargeDay(2027, 12, 1)).toBe("2027-12-01");
  });

  it("planIncludes só vale para os planos do jogo", () => {
    expect(planIncludes("basico", ["basico", "premium"])).toBe(true);
    expect(planIncludes("premium", ["premium"])).toBe(true);
    expect(planIncludes("basico", ["premium"])).toBe(false);
    expect(planIncludes("premium", [])).toBe(false);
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

describe("dias nas respostas da assinatura", () => {
  const plano = { id: "basico", nome: "Básico", preco: 29.9, jogos_inclusos: 10, teste_gratis_dias: 7 };

  it("aceitam só AAAA-MM-DD", () => {
    expect(planSchema.safeParse({ ...plano, hoje: "2027-01-15" }).success).toBe(true);
    for (const hoje of ["2027-1-15", "15/01/2027", "2027-01-15T00:00:00.000Z", ""]) {
      expect(planSchema.safeParse({ ...plano, hoje }).success, hoje).toBe(false);
    }
  });
});
