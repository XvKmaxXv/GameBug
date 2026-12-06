import type { Charge } from "@gamebug/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { ChargesTable } from "./ChargesTable";

afterEach(cleanup);

const cobranca = (over: Partial<Charge> = {}): Charge => ({
  id: "c1",
  numero: "AS-0001",
  data: "2026-01-10T15:00:00.000Z",
  tipo: "assinatura",
  plano: "premium",
  valor: 49.9,
  status: "aprovada",
  motivo: null,
  cartao_final: "1111",
  ...over,
});
const texto = (el: HTMLElement) => (el.textContent ?? "").replace(/\s/g, " ");

describe("ChargesTable", () => {
  test("lista número, data, descrição, valor, cartão e status", () => {
    render(
      <ChargesTable
        cobrancas={[
          cobranca({ id: "c4", numero: "AS-0004", tipo: "pendencia", plano: "basico", valor: 29.9 }),
          cobranca({
            id: "c3",
            numero: "AS-0003",
            tipo: "renovacao",
            plano: "basico",
            status: "recusada",
            motivo: "Saldo insuficiente.",
            data: "2026-01-11T02:00:00.000Z",
          }),
          cobranca({ id: "c2", numero: "AS-0002", tipo: "upgrade", valor: 6.45 }),
          cobranca(),
        ]}
      />,
    );
    const l1 = screen.getByTestId("cobranca-AS-0001");
    expect(texto(l1)).toContain("10/01/2026");
    expect(texto(l1)).toContain("Assinatura Premium");
    expect(texto(l1)).toContain("R$ 49,90");
    expect(texto(l1)).toContain("final 1111");
    expect(within(l1).getByText("Aprovada")).toBeTruthy();
    expect(texto(screen.getByTestId("cobranca-AS-0002"))).toContain("Upgrade para Premium");
    expect(texto(screen.getByTestId("cobranca-AS-0002"))).toContain("R$ 6,45");
    const l3 = screen.getByTestId("cobranca-AS-0003");
    expect(texto(l3)).toContain("Renovação Básico");
    expect(texto(l3)).toContain("10/01/2026"); // 02:00Z é 23:00 de Brasília do dia 10
    expect(within(l3).getByText("Recusada: Saldo insuficiente.")).toBeTruthy();
    expect(texto(screen.getByTestId("cobranca-AS-0004"))).toContain("Pagamento da pendência Básico");
  });

  test("vazio mostra a mensagem", () => {
    render(<ChargesTable cobrancas={[]} />);
    expect(screen.getByText("Nenhuma cobrança ainda.")).toBeTruthy();
  });
});
