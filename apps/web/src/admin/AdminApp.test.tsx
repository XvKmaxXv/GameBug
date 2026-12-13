import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "@/App";
import { mockApi, problem, sentBody } from "@/test/api";

const ME = { usuario: "admin", expira_em: "2026-12-13T20:00:00.000Z" };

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

let local = "";
function LocationSpy() {
  const location = useLocation();
  local = `${location.pathname}${location.search}`;
  return null;
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
        <LocationSpy />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** `me` responde 401 até o login dar certo; depois, 200. */
function mockLogin(login: { status: number; body?: unknown } = { status: 200, body: ME }) {
  let logado = false;
  return mockApi({
    "GET /admin/me": () => (logado ? { status: 200, body: ME } : problem(401, "Faça login como admin.")),
    "POST /admin/login": () => {
      if (login.status === 200) logado = true;
      return login;
    },
  });
}

async function preencher(usuario: string, senha: string) {
  await userEvent.type(await screen.findByLabelText("Usuário"), usuario);
  await userEvent.type(screen.getByLabelText("Senha"), senha);
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  local = "";
});

describe("admin: guarda e login", () => {
  test("sem login vai ao login e, depois de entrar, volta à tela pedida", async () => {
    mockViewport(1280);
    const fetchMock = mockLogin();
    renderAt("/admin/bugs");
    expect(await screen.findByRole("heading", { level: 1, name: "Entrar no admin" })).toBeInTheDocument();
    expect(local).toBe(`/admin/login?volta=${encodeURIComponent("/admin/bugs")}`);

    await preencher("admin", "segredo");
    await waitFor(() => expect(local).toBe("/admin/bugs"));
    expect(
      sentBody(
        fetchMock,
        fetchMock.mock.calls.findIndex(([u]) => u === "/api/admin/login"),
      ),
    ).toEqual({
      usuario: "admin",
      senha: "segredo",
    });
    expect(await screen.findByRole("navigation", { name: "Admin" })).toBeInTheDocument();
  });

  test("login errado mostra o detail da API", async () => {
    mockViewport(1280);
    mockLogin(problem(401, "Usuário ou senha inválidos."));
    renderAt("/admin/login");
    await preencher("admin", "errada");
    expect(await screen.findByRole("alert")).toHaveTextContent("Usuário ou senha inválidos.");
    expect(screen.getByTestId("admin-login-erro")).toHaveTextContent("Usuário ou senha inválidos.");
  });

  test("tentativas demais mostram o 429", async () => {
    mockViewport(1280);
    mockLogin(problem(429, "Muitas tentativas. Tente de novo em 1 minuto."));
    renderAt("/admin/login");
    await preencher("admin", "errada");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitas tentativas. Tente de novo em 1 minuto.",
    );
  });

  test("campos vazios mostram os erros sem chamar a API", async () => {
    mockViewport(1280);
    const fetchMock = mockLogin();
    renderAt("/admin/login");
    await userEvent.click(await screen.findByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("usuario é obrigatório")).toBeInTheDocument();
    expect(screen.getByText("senha é obrigatório")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => u === "/api/admin/login")).toBe(false);
  });

  test.each(["https://exemplo.test", "//x", "/jogos"])("volta=%s cai em /admin/sessoes", async (volta) => {
    mockViewport(1280);
    mockLogin();
    renderAt(`/admin/login?volta=${encodeURIComponent(volta)}`);
    await preencher("admin", "segredo");
    await waitFor(() => expect(local).toBe("/admin/sessoes"));
  });

  test("já logado, o login vai direto para a volta", async () => {
    mockViewport(1280);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt(`/admin/login?volta=${encodeURIComponent("/admin/pacotes")}`);
    await waitFor(() => expect(local).toBe("/admin/pacotes"));
  });
});

describe("admin: separado do site", () => {
  test("não chama a sessão do site nem mostra rodapé e sino", async () => {
    mockViewport(1280);
    const fetchMock = mockLogin();
    renderAt("/admin/login");
    await screen.findByRole("heading", { level: 1, name: "Entrar no admin" });
    const urls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(urls.some((u) => u.startsWith("/api/auth/me"))).toBe(false);
    expect(urls.some((u) => u.startsWith("/api/session/flags"))).toBe(false);
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Notificações/ })).not.toBeInTheDocument();
  });

  test("noindex e título enquanto o admin está montado", async () => {
    mockViewport(1280);
    mockLogin();
    const { unmount } = renderAt("/admin/login");
    await screen.findByRole("heading", { level: 1, name: "Entrar no admin" });
    expect(document.head.querySelector('meta[name="robots"][content="noindex"]')).not.toBeNull();
    expect(document.title).toBe("GameBug Admin");
    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.title).not.toBe("GameBug Admin");
  });
});

describe("admin: layout", () => {
  test("os 6 links na ordem, sem cabeçalho do site", async () => {
    mockViewport(1280);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt("/admin/nao-existe");
    const nav = await screen.findByRole("navigation", { name: "Admin" });
    expect(nav).toHaveAttribute("data-testid", "admin-nav");
    const nomes = within(nav)
      .getAllByRole("link")
      .map((l) => l.textContent);
    expect(nomes).toEqual(["Sessões", "Bugs", "Pacotes", "Usuários", "Telas", "Banco"]);
    expect(within(nav).getByRole("link", { name: "Bugs" })).toHaveAttribute("href", "/admin/bugs");
    expect(screen.getByText("Página não encontrada no admin.")).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  test("o link da tela atual tem aria-current", async () => {
    mockViewport(1280);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt("/admin/bugs");
    const nav = await screen.findByRole("navigation", { name: "Admin" });
    expect(within(nav).getByRole("link", { name: "Bugs" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Sessões" })).not.toHaveAttribute("aria-current");
  });

  test("/admin leva a /admin/sessoes", async () => {
    mockViewport(1280);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt("/admin");
    await waitFor(() => expect(local).toBe("/admin/sessoes"));
  });

  test("Sair chama o logout e vai ao login", async () => {
    mockViewport(1280);
    const fetchMock = mockApi({
      "GET /admin/me": { status: 200, body: ME },
      "POST /admin/logout": { status: 204 },
    });
    renderAt("/admin/bugs");
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
    await waitFor(() => expect(local).toBe("/admin/login"));
    expect(
      fetchMock.mock.calls.some(([u, init]) => u === "/api/admin/logout" && init?.method === "POST"),
    ).toBe(true);
    expect(await screen.findByRole("heading", { level: 1, name: "Entrar no admin" })).toBeInTheDocument();
  });

  test("Sair com o logout falhando vai ao login e mostra o aviso", async () => {
    mockViewport(1280);
    mockApi({
      "GET /admin/me": { status: 200, body: ME },
      "POST /admin/logout": problem(502, "Bad Gateway"),
    });
    renderAt("/admin/bugs");
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
    await waitFor(() => expect(local).toBe("/admin/login"));
    expect(await screen.findByTestId("admin-login-aviso")).toHaveTextContent(
      "Não foi possível encerrar a sessão no servidor",
    );
  });

  test("sessão do admin vencida leva ao login", async () => {
    mockViewport(1280);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt("/admin/bugs");
    await screen.findByRole("navigation", { name: "Admin" });
    window.dispatchEvent(new Event("gb:admin-expirou"));
    await waitFor(() => expect(local).toBe(`/admin/login?volta=${encodeURIComponent("/admin/bugs")}`));
  });

  test("no celular a navegação fica atrás do botão Menu", async () => {
    mockViewport(390);
    mockApi({ "GET /admin/me": { status: 200, body: ME } });
    renderAt("/admin/bugs");
    const botao = await screen.findByRole("button", { name: "Menu" });
    expect(botao).toHaveAttribute("data-testid", "admin-menu-botao");
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: "Admin" })).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Admin" });
    expect(botao).toHaveAttribute("aria-controls", nav.id);
    expect(within(nav).getAllByRole("link")).toHaveLength(6);

    await userEvent.click(within(nav).getByRole("link", { name: "Pacotes" }));
    await waitFor(() => expect(local).toBe("/admin/pacotes"));
    expect(screen.queryByRole("navigation", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
  });
});
