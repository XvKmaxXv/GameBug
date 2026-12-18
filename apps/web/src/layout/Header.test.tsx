import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { NotificationsContext } from "@/realtime/NotificationsProvider";
import { mockApi } from "@/test/api";
import { Header } from "./Header";

function renderHeader(auth: Partial<AuthValue>, mobile = false) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: mobile, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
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
        <NotificationsContext.Provider
          value={{ lista: undefined, marcarLida: vi.fn(), marcarTodas: vi.fn() }}
        >
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </NotificationsContext.Provider>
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
  test("logado, a barra tem a navegação principal e a conta fica no menu do avatar", async () => {
    const auth = renderHeader({ status: "logado", me: ME });
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Início", "Jogos", "Biblioteca", "Assinatura", "Documentação"]);
    expect(screen.getByTestId("header-biblioteca")).toHaveAttribute("href", "/biblioteca");
    expect(screen.getByTestId("header-notificacoes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Carrinho" })).toHaveAttribute("href", "/carrinho");
    for (const id of ["perfil", "pedidos", "lista-desejos", "minha-sessao", "sair", "usuario"]) {
      expect(screen.queryByTestId(`header-${id}`)).toBeNull();
    }

    const botao = screen.getByTestId("header-menu-conta");
    expect(botao).toHaveAttribute("aria-haspopup", "menu");
    await userEvent.click(botao);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByTestId("header-usuario")).toHaveTextContent("Fulana de Tal");
    expect(within(menu).getByText("qa_user")).toBeInTheDocument();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual(["Perfil", "Pedidos", "Lista de desejos", "Minha sessão", "Sair"]);
    expect(screen.getByTestId("header-perfil")).toHaveAttribute("href", "/perfil");
    expect(screen.getByTestId("header-pedidos")).toHaveAttribute("href", "/pedidos");
    expect(screen.getByTestId("header-lista-desejos")).toHaveAttribute("href", "/lista-de-desejos");
    expect(screen.getByTestId("header-minha-sessao")).toHaveAttribute("href", "/minha-sessao");
    await userEvent.click(screen.getByTestId("header-sair"));
    expect(auth.logout).toHaveBeenCalled();
  });

  test("pelo teclado: Enter abre, seta move o foco, Esc fecha e devolve o foco ao avatar", async () => {
    renderHeader({ status: "logado", me: ME });
    const botao = screen.getByTestId("header-menu-conta");
    botao.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    const itens = within(menu).getAllByRole("menuitem");
    expect(itens[0]).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(itens[1]).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(botao).toHaveFocus();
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

  test("anônimo mostra Entrar, sem Biblioteca nem menu da conta", () => {
    renderHeader({ status: "anonimo" });
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Início", "Jogos", "Assinatura", "Documentação"]);
    expect(screen.getByTestId("header-entrar")).toHaveAttribute("href", "/login");
    expect(screen.queryByTestId("header-biblioteca")).toBeNull();
    expect(screen.queryByTestId("header-menu-conta")).toBeNull();
  });

  test("carregando não mostra nem Entrar nem o menu da conta", () => {
    renderHeader({ status: "carregando" });
    expect(screen.queryByTestId("header-entrar")).toBeNull();
    expect(screen.queryByTestId("header-menu-conta")).toBeNull();
  });

  test("celular: a gaveta fechada não aponta para id inexistente; aberta lista tudo sem submenu", async () => {
    const auth = renderHeader({ status: "logado", me: ME }, true);
    const toggle = screen.getByRole("button", { name: "Abrir menu" });
    expect(toggle).not.toHaveAttribute("aria-controls");
    await userEvent.click(toggle);
    const gaveta = screen.getByRole("navigation", { name: "Principal" });
    expect(toggle).toHaveAttribute("aria-controls", gaveta.id);
    expect(gaveta.id).not.toBe("");
    expect(screen.queryByTestId("header-menu-conta")).toBeNull();
    expect(within(gaveta).getByTestId("header-usuario")).toHaveTextContent("Fulana de Tal");
    expect(within(gaveta).getByRole("group", { name: "Usuário" })).toBeInTheDocument();
    for (const nome of [
      "Início",
      "Jogos",
      "Biblioteca",
      "Assinatura",
      "Documentação",
      "Perfil",
      "Pedidos",
      "Lista de desejos",
      "Minha sessão",
    ]) {
      expect(within(gaveta).getByRole("link", { name: nome })).toBeInTheDocument();
    }
    await userEvent.click(within(gaveta).getByTestId("header-sair"));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
