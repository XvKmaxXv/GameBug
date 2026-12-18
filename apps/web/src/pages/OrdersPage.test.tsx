import type { OrderSummary } from "@gamebug/shared";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, semRespostaUmaVez } from "@/test/api";
import { OrdersPage } from "./OrdersPage";

const resumo = (numero: string, status: OrderSummary["status"], total: number): OrderSummary => ({
  id: `id-${numero}`,
  numero,
  criado_em: "2026-01-10T12:00:00.000Z",
  status,
  quantidade: 2,
  total,
});

function abrir() {
  return renderComAuth(
    <Routes>
      <Route path="/pedidos" element={<OrdersPage />} />
    </Routes>,
    logado,
    "/pedidos",
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OrdersPage", () => {
  test("sem resposta da API: alerta com Tentar novamente, que carrega a lista", async () => {
    const f = mockApi({ "GET /orders": { status: 200, body: [resumo("1001", "pago", 125)] } });
    semRespostaUmaVez(f, "/api/orders");
    abrir();
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível carregar os pedidos.");
    await userEvent.click(within(alerta).getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText(/1001/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("lista de pedidos com status em português", async () => {
    mockApi({
      "GET /orders": {
        status: 200,
        body: [
          resumo("1001", "pago", 125),
          resumo("1002", "aguardando_pagamento", 50),
          resumo("1003", "recusado", 10),
          resumo("1004", "expirado", 20),
        ],
      },
    });
    abrir();
    const lista = await screen.findByTestId("pedidos-lista");
    const p1 = within(lista).getByTestId("pedido-1001");
    expect(p1).toHaveTextContent("Pedido 1001");
    expect(p1).toHaveTextContent("10/01/2026");
    expect(p1).toHaveTextContent("2 itens");
    expect(p1).toHaveTextContent(/R\$\s125,00/);
    expect(p1).toHaveTextContent("Pago");
    expect(screen.getByTestId("pedido-1002")).toHaveTextContent("Aguardando pagamento");
    expect(screen.getByTestId("pedido-1003")).toHaveTextContent("Recusado");
    expect(screen.getByTestId("pedido-1004")).toHaveTextContent("Expirado");
    expect(within(p1).getByRole("link", { name: "Pedido 1001" })).toHaveAttribute("href", "/pedidos/id-1001");
  });

  test("data do pedido em horário de Brasília", async () => {
    mockApi({
      "GET /orders": {
        status: 200,
        body: [{ ...resumo("1005", "pago", 10), criado_em: "2026-01-10T01:30:00.000Z" }],
      },
    });
    abrir();
    expect(await screen.findByTestId("pedido-1005")).toHaveTextContent("09/01/2026");
  });

  test("sem pedidos", async () => {
    mockApi({ "GET /orders": { status: 200, body: [] } });
    abrir();
    expect(await screen.findByTestId("pedidos-vazio")).toHaveTextContent("Você ainda não fez pedidos");
  });
});
