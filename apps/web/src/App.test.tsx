import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "./App";

function mockViewport(width: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      const matches = max ? width <= Number(max[1]) : false;
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  );
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  test("home mostra o nome e o link para os jogos", () => {
    mockViewport(1280);
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: "GameBug" })).toBeInTheDocument();
    expect(screen.queryByText("Em construção")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Ver todos os jogos" })[0]).toHaveAttribute("href", "/jogos");
  });

  test("/docs mostra a introdução", () => {
    mockViewport(1280);
    renderAt("/docs");
    expect(
      screen.getByRole("heading", { level: 1, name: "Documentação oficial do GameBug" }),
    ).toBeInTheDocument();
    const indice = screen.getByRole("navigation", { name: "Índice da documentação" });
    expect(within(indice).getByRole("link", { name: "Documentação oficial do GameBug" })).toBeInTheDocument();
  });

  test("/docs renderiza tabelas do markdown", () => {
    mockViewport(1280);
    renderAt("/docs");
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Área" })).toBeInTheDocument();
  });

  test("rota inexistente mostra 404", () => {
    mockViewport(1280);
    renderAt("/nao-existe");
    expect(screen.getByText("Página não encontrada.")).toBeInTheDocument();
  });

  test("aviso de treino aparece em todas as páginas", () => {
    mockViewport(1280);
    renderAt("/nao-existe");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Ambiente de treino para QA");
  });

  test("no desktop o menu fica visível, sem hambúrguer", () => {
    mockViewport(1280);
    renderAt("/");
    expect(screen.queryByRole("button", { name: "Abrir menu" })).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument();
  });

  test("menu vira hambúrguer no celular", async () => {
    mockViewport(375);
    renderAt("/");
    const botao = screen.getByRole("button", { name: "Abrir menu" });
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: "Principal" })).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument();
  });
});
