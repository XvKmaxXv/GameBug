import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SESSION_EXPIRED_EVENT } from "@/api/client";
import { loadFlags, saveFlags } from "@/presentation/flags";
import { mockApi } from "@/test/api";
import { AuthProvider, useAuth } from "./AuthProvider";
import { RequireAuth } from "./RequireAuth";

const ME = {
  usuario: {
    login: "qa_user",
    nome: "qa_user",
    tipo: "pre_cadastrado",
    nome_exibicao: "qa_user",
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

function Protegida() {
  const { logout } = useAuth();
  return (
    <button type="button" onClick={() => void logout()}>
      Sair
    </button>
  );
}

function Onde() {
  const l = useLocation();
  const { status } = useAuth();
  return <p data-testid="onde" data-auth={status}>{`${l.pathname}${l.search}`}</p>;
}

/** Espera o AuthProvider terminar de carregar a sessão (o aviso de expirada, se vier, sai antes disso). */
const carregou = () =>
  waitFor(() => expect(screen.getByTestId("onde")).not.toHaveAttribute("data-auth", "carregando"));

afterEach(() => vi.unstubAllGlobals());

describe("AuthProvider", () => {
  test("sair de uma página protegida leva a /login, sem ?volta", async () => {
    mockApi({ "GET /auth/me": { status: 200, body: ME }, "POST /auth/logout": { status: 204 } });
    render(
      <MemoryRouter
        initialEntries={["/minha-sessao"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <Routes>
            <Route
              path="/minha-sessao"
              element={
                <RequireAuth>
                  <Protegida />
                </RequireAuth>
              }
            />
            <Route path="/login" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
    expect(await screen.findByTestId("onde")).toHaveTextContent(/^\/login$/);
  });

  test("sessão expirada numa página protegida leva ao aviso, guardando a volta", async () => {
    mockApi({ "GET /auth/me": { status: 200, body: ME } });
    render(
      <MemoryRouter
        initialEntries={["/minha-sessao"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <Routes>
            <Route
              path="/minha-sessao"
              element={
                <RequireAuth>
                  <Protegida />
                </RequireAuth>
              }
            />
            <Route path="/login" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Sair" });
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    const onde = await screen.findByTestId("onde");
    const url = new URL(onde.textContent ?? "", "http://x");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("expirou")).toBe("1");
    expect(url.searchParams.get("volta")).toBe("/minha-sessao");
  });

  function renderProtegida() {
    return render(
      <MemoryRouter
        initialEntries={["/minha-sessao"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <Routes>
            <Route
              path="/minha-sessao"
              element={
                <RequireAuth>
                  <Protegida />
                </RequireAuth>
              }
            />
            <Route path="/login" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  }
  const PROBLEMA = {
    type: "about:blank",
    title: "Não autenticado",
    status: 401,
    detail: "Sessão expirada ou inválida.",
  };

  test("recarregar com a sessão vencida (havia login) mostra o aviso e guarda a volta", async () => {
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    renderProtegida();
    const url = new URL((await screen.findByTestId("onde")).textContent ?? "", "http://x");
    expect(url.searchParams.get("expirou")).toBe("1");
    expect(url.searchParams.get("volta")).toBe("/minha-sessao");
    localStorage.clear();
  });

  test("o aviso aparece uma vez por sessão morta: a próxima visita a uma página aberta é de visitante, e as flags ficam para o aviso", async () => {
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    const { unmount } = renderProtegida();
    await screen.findByText(/expirou=1/);
    // As flags continuam: o aviso de sessão expirada (e as variações dele) ainda precisam delas.
    expect(loadFlags()).not.toBeNull();
    unmount();

    render(
      <MemoryRouter initialEntries={["/jogos"]}>
        <AuthProvider>
          <Routes>
            <Route path="*" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await carregou();
    expect(screen.getByTestId("onde")).toHaveTextContent("/jogos");
    expect(loadFlags()).not.toBeNull();
    localStorage.clear();
  });

  test("login novo depois do aviso: uma nova expiração volta a avisar", async () => {
    localStorage.clear();
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    const primeira = renderProtegida();
    await screen.findByText(/expirou=1/);
    primeira.unmount();
    saveFlags({ nonce: "n2", tokens: ["bbbbbbbbbbbbbbbb"] }); // como faz o login
    renderProtegida();
    const url = new URL((await screen.findByTestId("onde")).textContent ?? "", "http://x");
    expect(url.searchParams.get("expirou")).toBe("1");
    localStorage.clear();
  });

  test("visitante sem login anterior vai ao login sem o aviso", async () => {
    localStorage.clear();
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    renderProtegida();
    const url = new URL((await screen.findByTestId("onde")).textContent ?? "", "http://x");
    expect(url.searchParams.get("expirou")).toBeNull();
    expect(url.searchParams.get("volta")).toBe("/minha-sessao");
  });

  function renderLogin() {
    return render(
      <MemoryRouter
        initialEntries={["/login"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <Routes>
            <Route path="*" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  test("abrir /login com as flags de uma sessão que morreu sem estar aberta não mostra o aviso", async () => {
    // Login, depois o navegador fechou (os cookies são de sessão) ou a sessão venceu sem página aberta:
    // as flags ficam no localStorage. Quem abre /login está indo entrar; não há sessão viva nesta visita.
    localStorage.clear();
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    renderLogin();
    await carregou();
    expect(screen.getByTestId("onde")).toHaveTextContent(/^\/login$/);
    localStorage.clear();
  });

  test.each(["/cadastro", "/esqueci-senha", "/redefinir-senha", "/confirmar"])(
    "abrir %s com as flags de uma sessão morta não mostra o aviso, como no /login",
    async (rota) => {
      localStorage.clear();
      saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
      mockApi({
        "GET /auth/me": { status: 401, body: PROBLEMA },
        "POST /auth/refresh": { status: 401, body: PROBLEMA },
      });
      render(
        <MemoryRouter
          initialEntries={[rota]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <AuthProvider>
            <Routes>
              <Route path="*" element={<Onde />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );
      await carregou();
      expect(screen.getByTestId("onde")).toHaveTextContent(new RegExp(`^${rota}$`));
      localStorage.clear();
    },
  );

  test("abrir /login sem nunca ter entrado não mostra o aviso", async () => {
    localStorage.clear();
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    renderLogin();
    await carregou();
    expect(screen.getByTestId("onde")).toHaveTextContent(/^\/login$/);
  });

  test("abrir /login depois de Sair não mostra o aviso", async () => {
    mockApi({ "GET /auth/me": { status: 200, body: ME }, "POST /auth/logout": { status: 204 } });
    renderProtegida();
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
    await screen.findByTestId("onde");
    cleanup();
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    renderLogin();
    await carregou();
    expect(screen.getByTestId("onde")).toHaveTextContent(/^\/login$/);
  });

  test("abrir /login com flags velhas não guarda o aviso para depois: a próxima página aberta é de visitante", async () => {
    localStorage.clear();
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] });
    mockApi({
      "GET /auth/me": { status: 401, body: PROBLEMA },
      "POST /auth/refresh": { status: 401, body: PROBLEMA },
    });
    const login = renderLogin();
    await carregou();
    login.unmount();
    render(
      <MemoryRouter
        initialEntries={["/jogos"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <Routes>
            <Route path="*" element={<Onde />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await carregou();
    expect(screen.getByTestId("onde")).toHaveTextContent(/^\/jogos$/);
    localStorage.clear();
  });

  test("sessão viva que expira com a pessoa em /login continua mostrando o aviso", async () => {
    localStorage.clear();
    mockApi({
      "GET /auth/me": { status: 200, body: ME },
      "GET /session/flags": { status: 200, body: { nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa"] } },
    });
    renderLogin();
    await vi.waitFor(() => expect(loadFlags()).not.toBeNull());
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    await vi.waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent(/^\/login\?expirou=1$/));
    localStorage.clear();
  });

  test("sessão aberta pela API (só cookies, sem flags) busca as flags", async () => {
    localStorage.clear();
    mockApi({
      "GET /auth/me": { status: 200, body: ME },
      "GET /session/flags": { status: 200, body: { nonce: "n9", tokens: ["bbbbbbbbbbbbbbbb"] } },
    });
    renderProtegida();
    await screen.findByRole("button", { name: "Sair" });
    await vi.waitFor(() => expect(loadFlags()).toEqual({ nonce: "n9", tokens: ["bbbbbbbbbbbbbbbb"] }));
    localStorage.clear();
  });

  test("recarregar com erro de rede ou 5xx mantém a pessoa logada", async () => {
    let falha: "rede" | "500" | null = null;
    const fetchMock = mockApi({
      "GET /auth/me": () => (falha === "500" ? { status: 500, body: {} } : { status: 200, body: ME }),
    });
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (u: string, init: RequestInit = {}) => {
      if (u === "/api/auth/me" && falha === "rede") throw new TypeError("Failed to fetch");
      return base(u, init);
    });
    saveFlags({ nonce: "n", tokens: [] });
    function Painel() {
      const { status, recarregar } = useAuth();
      return (
        <>
          <p>status {status}</p>
          <button type="button" onClick={() => void recarregar?.().catch(() => undefined)}>
            Recarregar
          </button>
        </>
      );
    }
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <Painel />
        </AuthProvider>
      </MemoryRouter>,
    );
    await screen.findByText("status logado");
    falha = "rede";
    await userEvent.click(screen.getByRole("button", { name: "Recarregar" }));
    expect(screen.getByText("status logado")).toBeInTheDocument();
    falha = "500";
    await userEvent.click(screen.getByRole("button", { name: "Recarregar" }));
    expect(screen.getByText("status logado")).toBeInTheDocument();
    localStorage.clear();
  });
});
