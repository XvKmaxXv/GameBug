import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { Header } from "@/layout/Header";
import { BADGE_LAZY } from "@/presentation/ids";
import { mockApi } from "@/test/api";
import { CartBadge } from "./CartBadge";
import { cart } from "./test-cart";
import { useCart } from "./useCart";

const A = { id: 1, slug: "a", preco: 10 };
const B = { id: 2, slug: "b", preco: 20 };

function Acoes() {
  const c = useCart();
  return (
    <>
      <button onClick={() => void c.remover(1)}>remover</button>
      <button onClick={() => void c.adicionar(1)}>adicionar</button>
    </>
  );
}

function montar() {
  let atual = [A, B];
  mockApi({
    "GET /cart": () => ({ status: 200, body: cart(atual) }),
    "DELETE /cart/items/1": () => {
      atual = [B];
      return { status: 200, body: cart(atual) };
    },
    "POST /cart/items": () => {
      atual = [A, B];
      return { status: 201, body: cart(atual) };
    },
  });
  return renderComAuth(
    <>
      <CartBadge />
      <Acoes />
    </>,
    logado,
  );
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    montar();
    await screen.findByRole("link", { name: "Carrinho, 2 itens" });
    await esperar(50); // as flags são lidas de forma assíncrona
    await userEvent.click(screen.getByRole("button", { name: "remover" }));
    await esperar(50);
    expect(screen.getByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "adicionar" }));
    await esperar(50);
    expect(screen.getByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument();
  });

  test("com a variação, adicionar além do maior valor aumenta", async () => {
    ligarVariacoes(BADGE_LAZY);
    let atual = [A];
    mockApi({
      "GET /cart": () => ({ status: 200, body: cart(atual) }),
      "POST /cart/items": () => {
        atual = [A, B];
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
    await screen.findByRole("link", { name: "Carrinho, 1 item" });
    await userEvent.click(screen.getByRole("button", { name: "adicionar" }));
    await waitFor(() => expect(screen.getByRole("link", { name: "Carrinho, 2 itens" })).toBeInTheDocument());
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
});
