import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { ligarVariacoes, logado, ME_QA, renderComAuth } from "@/catalog/test-utils";
import { Header } from "@/layout/Header";
import { BADGE_LAZY } from "@/presentation/ids";
import { mockApi } from "@/test/api";
import { CartBadge } from "./CartBadge";
import { cart } from "./test-cart";
import { useCart, useResetCommerce } from "./useCart";

const A = { id: 1, slug: "a", preco: 10 };
const B = { id: 2, slug: "b", preco: 20 };

/** Botões que mexem no carrinho e a quantidade que o cache guarda (sem o filtro do selo). */
function Acoes() {
  const c = useCart();
  return (
    <>
      <button onClick={() => void c.remover(1)}>remover</button>
      <button onClick={() => void c.adicionar(2)}>adicionar</button>
      <span>{`cache:${c.data?.quantidade ?? "-"}`}</span>
    </>
  );
}

function montar(inicial = [A, B]) {
  let atual = inicial;
  const fetchMock = mockApi({
    "GET /cart": () => ({ status: 200, body: cart(atual) }),
    "DELETE /cart/items/1": () => {
      atual = atual.filter((i) => i.id !== 1);
      return { status: 200, body: cart(atual) };
    },
    "POST /cart/items": () => {
      atual = [...atual, B];
      return { status: 201, body: cart(atual) };
    },
  });
  renderComAuth(
    <>
      <CartBadge />
      <Acoes />
    </>,
    logado,
  );
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("CartBadge", () => {
  test("mostra a quantidade e atualiza ao remover", async () => {
    montar();
    const link = await screen.findByRole("link", { name: "Carrinho, 2 itens" });
    expect(link).toHaveAttribute("href", "/carrinho");
    await userEvent.click(screen.getByRole("button", { name: "remover" }));
    expect(await screen.findByRole("link", { name: "Carrinho, 1 item" })).toBeInTheDocument();
  });

  test("com a variação, remover não diminui; adicionar aumenta", async () => {
    ligarVariacoes(BADGE_LAZY);
    const fetchMock = montar();
    await screen.findByRole("link", { name: "Carrinho, 2 itens" });
    await userEvent.click(screen.getByRole("button", { name: "remover" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u, i]) => u === "/api/cart/items/1" && i?.method === "DELETE")).toBe(
        true,
      ),
    );
    await waitFor(() => expect(screen.getByText("cache:1")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "adicionar" }));
    await waitFor(() => expect(screen.getByText("cache:2")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
  });

  test("com a variação, adicionar além do maior valor aumenta", async () => {
    ligarVariacoes(BADGE_LAZY);
    montar([A]);
    await screen.findByRole("link", { name: "Carrinho, 1 item" });
    await userEvent.click(screen.getByRole("button", { name: "adicionar" }));
    expect(await screen.findByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
  });

  test("anônimo não vê o carrinho", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const fetchMock = mockApi({});
    renderComAuth(<Header />, {});
    expect(screen.getByRole("link", { name: "Entrar" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Carrinho/ })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a sessão seguinte não herda o carrinho da anterior", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    ligarVariacoes(BADGE_LAZY);
    let itens = [A, B];
    mockApi({ "GET /cart": () => ({ status: 200, body: cart(itens) }) });
    const outro: AuthValue["me"] = {
      ...ME_QA,
      usuario: { ...ME_QA.usuario, login: "outra", nome: "outra" },
      sessao: { ...ME_QA.sessao, id: "0a1b2c3d-0000-4000-8000-000000000002" },
    };
    const base = { login: vi.fn(), logout: vi.fn() };
    const estados: Record<string, AuthValue> = {
      qa: { ...base, status: "logado", me: ME_QA },
      fora: { ...base, status: "anonimo", me: null },
      outro: { ...base, status: "logado", me: outro },
    };
    function Raiz() {
      const [qual, setQual] = useState("qa");
      return (
        <AuthContext.Provider value={estados[qual]!}>
          <Cena qual={qual} avancar={setQual} />
        </AuthContext.Provider>
      );
    }
    function Cena({ qual, avancar }: { qual: string; avancar: (q: string) => void }) {
      useResetCommerce();
      return (
        <>
          <Header />
          <button
            onClick={() => {
              if (qual === "fora") itens = [];
              avancar(qual === "qa" ? "fora" : "outro");
            }}
          >
            avançar
          </button>
        </>
      );
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Raiz />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "avançar" }));
    expect(screen.queryByRole("link", { name: /Carrinho/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "avançar" }));
    expect(await screen.findByRole("link", { name: "Carrinho, 0 itens" })).toBeInTheDocument();
  });
});
