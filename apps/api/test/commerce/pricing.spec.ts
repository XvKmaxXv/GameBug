import { describe, expect, it } from "vitest";
import { COUPONS, CUPOM_MINIMO, CUPOM_SO_PROMOCAO, CUPOM_EXPIRADO } from "../../src/commerce/coupons";
import { priceCart } from "../../src/commerce/pricing";
import { GAMES } from "../../src/catalog/data/games";

const CERTO = { acumulaPromo: false, truncaPorItem: false, cupomNoAluguel: false };
const item = (vigenteCentavos: number, emPromocao = false) => ({
  vigenteCentavos,
  emPromocao,
  aluguel: false,
});
const aluguel = (vigenteCentavos: number) => ({ vigenteCentavos, emPromocao: false, aluguel: true });
const preco = (slug: string) => GAMES.find((g) => g.slug === slug)!.precoCentavos;

describe("priceCart", () => {
  it("sem cupom: total = subtotal", () => {
    expect(priceCart([item(7990), item(4990, true)], null, CERTO)).toEqual({
      subtotal: 12980,
      base: 7990,
      desconto: 0,
      total: 12980,
      recusa: null,
    });
  });

  it("BEMVINDO10 vale só sobre os itens sem promoção", () => {
    expect(priceCart([item(7990), item(4990, true)], COUPONS["BEMVINDO10"]!, CERTO)).toEqual({
      subtotal: 12980,
      base: 7990,
      desconto: 799,
      total: 12181,
      recusa: null,
    });
  });

  it("só itens em promoção: recusa; com acumulaPromo, desconto sobre o subtotal", () => {
    const itens = [item(9990, true), item(3990, true)];
    const certo = priceCart(itens, COUPONS["BEMVINDO10"]!, CERTO);
    expect(certo).toMatchObject({ desconto: 0, total: 13980, recusa: CUPOM_SO_PROMOCAO });
    expect(CUPOM_SO_PROMOCAO).toBe("Este cupom não vale para jogos em promoção.");
    const bug = priceCart(itens, COUPONS["BEMVINDO10"]!, { ...CERTO, acumulaPromo: true });
    expect(bug).toEqual({ subtotal: 13980, base: 13980, desconto: 1398, total: 12582, recusa: null });
  });

  it("acumulaPromo com item sem promoção: base é o subtotal", () => {
    const r = priceCart([item(7990), item(4990, true)], COUPONS["BEMVINDO10"]!, {
      ...CERTO,
      acumulaPromo: true,
    });
    expect(r).toMatchObject({ base: 12980, desconto: 1298, total: 11682 });
  });

  it("MENOS20: recusa abaixo de R$ 100,00 na base; vale com base de R$ 100,00", () => {
    expect(priceCart([item(9990)], COUPONS["MENOS20"]!, CERTO)).toMatchObject({
      desconto: 0,
      total: 9990,
      recusa: CUPOM_MINIMO,
    });
    expect(CUPOM_MINIMO).toBe("Este cupom vale para compras a partir de R$ 100,00.");
    expect(priceCart([item(10000)], COUPONS["MENOS20"]!, CERTO)).toEqual({
      subtotal: 10000,
      base: 10000,
      desconto: 2000,
      total: 8000,
      recusa: null,
    });
    // Itens em promoção não contam para o mínimo.
    expect(priceCart([item(9990), item(9990, true)], COUPONS["MENOS20"]!, CERTO).recusa).toBe(CUPOM_MINIMO);
  });

  it("VERAO2025: expirado", () => {
    expect(priceCart([item(7990)], COUPONS["VERAO2025"]!, CERTO)).toMatchObject({
      desconto: 0,
      recusa: CUPOM_EXPIRADO,
    });
    expect(CUPOM_EXPIRADO).toBe("Este cupom expirou.");
  });

  it("UMAVEZ: 15% arredondado uma vez; truncaPorItem dá 1 centavo a mais no total", () => {
    // Carrinho de exemplo do gabarito (CHK_TOTAL_CENTAVO): vale-dos-ecos + noite-sem-lua, R$ 79,90 cada.
    const x = preco("vale-dos-ecos");
    const y = preco("noite-sem-lua");
    expect([x, y]).toEqual([7990, 7990]);
    expect([(x * 15) % 100, (y * 15) % 100]).toEqual([50, 50]);
    const certo = priceCart([item(x), item(y)], COUPONS["UMAVEZ"]!, CERTO);
    expect(certo).toEqual({ subtotal: 15980, base: 15980, desconto: 2397, total: 13583, recusa: null });
    const bug = priceCart([item(x), item(y)], COUPONS["UMAVEZ"]!, { ...CERTO, truncaPorItem: true });
    expect(bug).toEqual({ subtotal: 15980, base: 15980, desconto: 2396, total: 13584, recusa: null });
  });

  it("meio centavo arredonda para cima", () => {
    expect(priceCart([item(7990)], COUPONS["UMAVEZ"]!, CERTO).desconto).toBe(1199);
  });

  it("UMAVEZ é o único de uso único", () => {
    const umaVez = Object.entries(COUPONS)
      .filter(([, c]) => "umaVez" in c && c.umaVez)
      .map(([k]) => k);
    expect(umaVez).toEqual(["UMAVEZ"]);
    expect(Object.keys(COUPONS).sort()).toEqual(["BEMVINDO10", "MENOS20", "UMAVEZ", "VERAO2025"]);
  });

  it("desconto nunca passa da base", () => {
    expect(
      priceCart([item(10000)], { tipo: "fixo", centavos: 50000, minimoCentavos: 0 }, CERTO),
    ).toMatchObject({ desconto: 10000, total: 0 });
  });

  it("só aluguéis + cupom: recusa de aluguéis; com cupomNoAluguel, desconto sobre os aluguéis", () => {
    const itens = [aluguel(1990), aluguel(2990)];
    const certo = priceCart(itens, COUPONS["BEMVINDO10"]!, CERTO);
    expect(certo).toMatchObject({ desconto: 0, total: 4980, recusa: "Este cupom não vale para aluguéis." });
    const bug = priceCart(itens, COUPONS["BEMVINDO10"]!, { ...CERTO, cupomNoAluguel: true });
    expect(bug).toEqual({ subtotal: 4980, base: 4980, desconto: 498, total: 4482, recusa: null });
  });

  it("compra de 7990 sem promoção + aluguel: o aluguel fica fora da base", () => {
    expect(priceCart([item(7990), aluguel(2990)], COUPONS["BEMVINDO10"]!, CERTO)).toEqual({
      subtotal: 10980,
      base: 7990,
      desconto: 799,
      total: 10181,
      recusa: null,
    });
  });

  it("compra só em promoção + aluguel: recusa da Etapa 3", () => {
    expect(priceCart([item(3990, true), aluguel(2990)], COUPONS["BEMVINDO10"]!, CERTO).recusa).toBe(
      CUPOM_SO_PROMOCAO,
    );
  });

  it("truncaPorItem só mexe nas compras", () => {
    const bug = { ...CERTO, truncaPorItem: true };
    // compra 1999 -> floor(199,9) = 199; o aluguel fica fora da base
    expect(priceCart([item(1999), aluguel(2999)], COUPONS["BEMVINDO10"]!, bug).desconto).toBe(199);
  });
});
