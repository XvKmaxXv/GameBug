import type { OrderSummary } from "@gamebug/shared";
import { cleanup, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi } from "@/test/api";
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
