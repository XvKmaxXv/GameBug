import type { Order } from "@gamebug/shared";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { mockApi, problem } from "@/test/api";
import { WISHLIST_KEY } from "@/wishlist/api";
import { OrderPage } from "./OrderPage";

const base: Order = {
  id: "o1",
  numero: "1001",
  criado_em: "2026-01-10T12:00:00.000Z",
  status: "pago",
  itens: [
    {
      jogo_id: 1,
      slug: "estrela",
      nome: "Jogo estrela",
      preco_pago: 100,
      preco_original: 100,
      tipo: "compra",
      dias: null,
      inicio: null,
      ultimo_dia: null,
      renovacao: null,
    },
    {
      jogo_id: 2,
      slug: "farol",
      nome: "Jogo farol",
      preco_pago: 25,
      preco_original: 25,
      tipo: "compra",
      dias: null,
      inicio: null,
      ultimo_dia: null,
      renovacao: null,
    },
  ],
  subtotal: 125,
  cupom: "PROMO10",
  desconto_cupom: 0,
  total: 100,
  pagamento: { tipo: "cartao", final: "1111", parcelas: 2 },
  comprador_email: "ana@example.test",
};

const pix: Order = {
  ...base,
  status: "aguardando_pagamento",
  cupom: null,
  total: 125,
  pagamento: { tipo: "pix", codigo: "PIX-ABC-123", expira_em: "2026-01-10T12:30:00.000Z" },
};

/** Abre o pedido como o checkout faz: navegando com o estado. */
function Entrada({ id, state }: { id: string; state: unknown }) {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate(`/pedidos/${id}`, { state });
  }, [navigate, id, state]);
  return null;
}

let cliente: QueryClient | null = null;

/** Guarda o QueryClient da tela para conferir o cache. */
function Sonda() {
  cliente = useQueryClient();
  return null;
}

function abrir(state?: unknown, id = "o1") {
  return renderComAuth(
    <>
      <Sonda />
      <Routes>
        <Route path="/" element={<Entrada id={id} state={state} />} />
        <Route path="/pedidos" element={<p>tela de pedidos</p>} />
        <Route path="/pedidos/:id" element={<OrderPage />} />
      </Routes>
    </>,
    logado,
  );
}

const brl = (v: string) => new RegExp(v.replace("$", "\\$").replace(/ /g, "\\s"));

const clipboardOriginal = Object.getOwnPropertyDescriptor(navigator, "clipboard");

afterEach(() => {
  if (clipboardOriginal) Object.defineProperty(navigator, "clipboard", clipboardOriginal);
  else Reflect.deleteProperty(navigator, "clipboard");
  cleanup();
  vi.unstubAllGlobals();
});

describe("OrderPage", () => {
  test("detalhe: desconto calculado mesmo sem o campo desconto_cupom", async () => {
    mockApi({ "GET /orders/o1": { status: 200, body: base } });
    abrir({ concluido: true });
    expect(await screen.findByTestId("pedido-numero")).toHaveTextContent("1001");
    expect(screen.getByTestId("pedido-status")).toHaveTextContent("Pago");
    expect(screen.getByTestId("pedido-item-estrela")).toHaveTextContent("Jogo estrela");
    expect(screen.getByTestId("pedido-subtotal")).toHaveTextContent(brl("R$ 125,00"));
    expect(screen.getByTestId("pedido-desconto")).toHaveTextContent(brl("R$ 25,00"));
    expect(screen.getByTestId("pedido-total")).toHaveTextContent(brl("R$ 100,00"));
    expect(screen.getByTestId("pedido-pagamento")).toHaveTextContent("Cartão final 1111, 2x");
    expect(screen.getByTestId("pedido-concluido")).toHaveTextContent("Compra concluída");
    expect(screen.getByTestId("pedido-concluido")).toHaveAttribute("role", "status");
  });

  test("item de aluguel e de renovação com período", async () => {
    const [a, b] = base.itens as [Order["itens"][number], Order["itens"][number]];
    const pedido: Order = {
      ...base,
      itens: [
        { ...a, tipo: "aluguel", dias: 7, inicio: "2026-12-05", ultimo_dia: "2026-12-11", renovacao: false },
        { ...b, tipo: "aluguel", dias: 7, inicio: null, ultimo_dia: "2026-12-14", renovacao: true },
      ],
    };
    mockApi({ "GET /orders/o1": { status: 200, body: pedido } });
    abrir();
    expect(await screen.findByTestId("pedido-item-estrela-periodo")).toHaveTextContent(
      "Aluguel — 7 dias, de 05/12/2026 a 11/12/2026",
    );
    expect(screen.getByTestId("pedido-item-farol-periodo")).toHaveTextContent(
      "Renovação — 7 dias, até 14/12/2026",
    );
  });

  test("detalhe: preço original riscado em item em promoção e código do cupom no desconto", async () => {
    const promo: Order = {
      ...base,
      itens: [
        {
          jogo_id: 1,
          slug: "estrela",
          nome: "Jogo estrela",
          preco_pago: 80,
          preco_original: 100,
          tipo: "compra",
          dias: null,
          inicio: null,
          ultimo_dia: null,
          renovacao: null,
        },
        {
          jogo_id: 2,
          slug: "farol",
          nome: "Jogo farol",
          preco_pago: 25,
          preco_original: 25,
          tipo: "compra",
          dias: null,
          inicio: null,
          ultimo_dia: null,
          renovacao: null,
        },
      ],
      subtotal: 105,
      total: 100,
    };
    mockApi({ "GET /orders/o1": { status: 200, body: promo } });
    abrir();
    const estrela = await screen.findByTestId("pedido-item-estrela");
    expect(estrela).toHaveTextContent(brl("R$ 80,00"));
    expect(estrela.querySelector("s")).toHaveTextContent(brl("R$ 100,00"));
    expect(screen.getByTestId("pedido-item-farol").querySelector("s")).toBeNull();
    expect(screen.getByText("Desconto (PROMO10)")).toBeInTheDocument();
    expect(screen.getByTestId("pedido-desconto")).toHaveTextContent(brl("R$ 5,00"));
  });

  test("sem concluído no estado, não mostra a confirmação", async () => {
    mockApi({ "GET /orders/o1": { status: 200, body: base } });
    abrir({ concluido: false });
    await screen.findByTestId("pedido-numero");
    expect(screen.queryByTestId("pedido-concluido")).toBeNull();
  });

  test("Pix: copiar e simular pagamento atualizam o status", async () => {
    let pago = false;
    const fetchMock = mockApi({
      "GET /orders/o1": () => ({ status: 200, body: pago ? { ...pix, status: "pago" } : pix }),
      "POST /orders/o1/pix/confirm": () => {
        pago = true;
        return { status: 200, body: { ...pix, status: "pago" } };
      },
    });
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    abrir();
    expect(await screen.findByTestId("pedido-pix-codigo")).toHaveTextContent("PIX-ABC-123");
    expect(screen.getByText(/Pague até 10\/01\/2026/)).toBeInTheDocument();
    expect(screen.getByTestId("pedido-status")).toHaveTextContent("Aguardando pagamento");

    await userEvent.click(screen.getByTestId("pedido-pix-copiar"));
    expect(escrever).toHaveBeenCalledWith("PIX-ABC-123");
    expect(await screen.findByText("Copiado")).toHaveAttribute("role", "status");

    await userEvent.click(screen.getByTestId("pedido-pix-simular"));
    await waitFor(() => expect(screen.getByTestId("pedido-status")).toHaveTextContent("Pago"));
    expect(screen.queryByTestId("pedido-pix-codigo")).toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => u === "/api/orders/o1/pix/confirm")).toBe(true);
  });

  test("Pix: se a cópia falha, avisa para copiar o código à mão", async () => {
    mockApi({ "GET /orders/o1": { status: 200, body: pix } });
    const escrever = vi.fn().mockRejectedValue(new DOMException("negado", "NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    abrir();
    await userEvent.click(await screen.findByTestId("pedido-pix-copiar"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível copiar. Selecione o código e copie.",
    );
    expect(screen.queryByText("Copiado")).toBeNull();
  });

  test("Pix confirmado invalida a lista de desejos do cache", async () => {
    mockApi({
      "GET /orders/o1": { status: 200, body: pix },
      "POST /orders/o1/pix/confirm": { status: 200, body: { ...pix, status: "pago" } },
    });
    abrir();
    const botao = await screen.findByTestId("pedido-pix-simular");
    cliente!.setQueryData(WISHLIST_KEY, []);
    expect(cliente!.getQueryState(WISHLIST_KEY)?.isInvalidated).toBe(false);
    await userEvent.click(botao);
    await waitFor(() => expect(cliente!.getQueryState(WISHLIST_KEY)?.isInvalidated).toBe(true));
  });

  test("prazo do Pix em horário de Brasília", async () => {
    mockApi({
      "GET /orders/o1": {
        status: 200,
        body: { ...pix, pagamento: { ...pix.pagamento, expira_em: "2026-01-10T01:30:00.000Z" } },
      },
    });
    abrir();
    expect(await screen.findByText(/Pague até 09\/01\/2026,? 22:30/)).toBeInTheDocument();
  });

  test("Pix expirado ao simular: mostra o erro e atualiza o status", async () => {
    let expirou = false;
    mockApi({
      "GET /orders/o1": () => ({ status: 200, body: expirou ? { ...pix, status: "expirado" } : pix }),
      "POST /orders/o1/pix/confirm": () => {
        expirou = true;
        return problem(409, "Este Pix expirou.");
      },
    });
    abrir();
    await userEvent.click(await screen.findByTestId("pedido-pix-simular"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este Pix expirou.");
    await waitFor(() => expect(screen.getByTestId("pedido-status")).toHaveTextContent("Expirado"));
    expect(screen.queryByTestId("pedido-pix-simular")).toBeNull();
  });

  test("Pix: 503 ao simular oferece Tentar de novo, que repete", async () => {
    let n = 0;
    const fetchMock = mockApi({
      "GET /orders/o1": () => ({ status: 200, body: n > 1 ? { ...pix, status: "pago" } : pix }),
      "POST /orders/o1/pix/confirm": () =>
        n++ === 0 ? problem(503, "Serviço indisponível.") : { status: 200, body: { ...pix, status: "pago" } },
    });
    abrir();
    await userEvent.click(await screen.findByTestId("pedido-pix-simular"));
    await userEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByTestId("pedido-status")).toHaveTextContent("Pago"));
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/orders/o1/pix/confirm")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });

  test("Pix sem resposta ao simular, mas pago: Tentar de novo relê e não repete", async () => {
    let pago = false;
    const fetchMock = mockApi({
      "GET /orders/o1": () => ({ status: 200, body: pago ? { ...pix, status: "pago" } : pix }),
    });
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (u: string, init: RequestInit = {}) => {
      if (u === "/api/orders/o1/pix/confirm") {
        pago = true;
        throw new TypeError("Failed to fetch");
      }
      return base(u, init);
    });
    abrir();
    await userEvent.click(await screen.findByTestId("pedido-pix-simular"));
    await userEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByTestId("pedido-status")).toHaveTextContent("Pago"));
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/orders/o1/pix/confirm")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("404 do pedido", async () => {
    mockApi({});
    abrir(undefined, "nao-existe");
    expect(await screen.findByText("Pedido não encontrado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para os pedidos" })).toHaveAttribute("href", "/pedidos");
  });
});
