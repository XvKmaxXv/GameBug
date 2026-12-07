import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { mockApi } from "@/test/api";
import { Header } from "./Header";

function renderHeader(auth: Partial<AuthValue>) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  mockApi({});
  const value: AuthValue = {
    status: "anonimo",
    me: null,
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    ...auth,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={value}>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return value;
}

afterEach(() => vi.unstubAllGlobals());

const ME = {
  usuario: {
    login: "qa_user",
    nome: "qa_user",
    tipo: "pre_cadastrado" as const,
    nome_exibicao: "Fulana de Tal",
    tem_avatar: false,
  },
  sessao: {
    id: "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b",
    inicio: "2026-01-10T12:00:00.000Z",
    expira_em: "2026-01-10T14:00:00.000Z",
    agora: "2026-01-10T12:00:00.000Z",
    seed: null,
  },
};

describe("Header", () => {
  test("logado mostra o nome, Minha sessão e Sair", async () => {
    const auth = renderHeader({ status: "logado", me: ME });
    expect(screen.getByTestId("header-usuario")).toHaveTextContent("Fulana de Tal");
    expect(screen.getByText("FT")).toBeInTheDocument();
    expect(screen.getByTestId("header-perfil")).toHaveAttribute("href", "/perfil");
    expect(screen.getByTestId("header-lista-desejos")).toHaveAttribute("href", "/lista-de-desejos");
    expect(screen.getByRole("link", { name: "Perfil" })).toBe(screen.getByTestId("header-perfil"));
    expect(screen.getByRole("link", { name: "Lista de desejos" })).toBe(
      screen.getByTestId("header-lista-desejos"),
    );
    expect(screen.getByRole("link", { name: "Minha sessão" })).toHaveAttribute("href", "/minha-sessao");
    expect(screen.getByRole("link", { name: "Pedidos" })).toHaveAttribute("href", "/pedidos");
    expect(screen.getByRole("link", { name: "Biblioteca" })).toHaveAttribute("href", "/biblioteca");
    expect(screen.getByRole("link", { name: "Carrinho" })).toHaveAttribute("href", "/carrinho");
    expect(screen.queryByRole("link", { name: "Entrar" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(auth.logout).toHaveBeenCalled();
  });

  test("com foto, o cabeçalho mostra a imagem em vez das iniciais", () => {
    renderHeader({
      status: "logado",
      me: { ...ME, usuario: { ...ME.usuario, tem_avatar: true } },
    });
    expect(screen.getByRole("img", { name: "Foto de perfil" })).toHaveAttribute(
      "src",
      expect.stringContaining("/api/profile/avatar?v="),
    );
    expect(screen.queryByText("FT")).toBeNull();
  });

  test("o link Assinatura aparece para todos", () => {
    renderHeader({ status: "anonimo" });
    expect(screen.getByRole("link", { name: "Assinatura" })).toHaveAttribute("href", "/assinatura");
  });

  test("anônimo mostra Entrar", () => {
    renderHeader({ status: "anonimo" });
    expect(screen.getByTestId("header-entrar")).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
  });

  test("carregando não mostra nem Entrar nem Sair", () => {
    renderHeader({ status: "carregando" });
    expect(screen.queryByTestId("header-entrar")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
  });
});
