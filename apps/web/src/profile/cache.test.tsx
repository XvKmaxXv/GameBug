import type { Profile } from "@gamebug/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { ME_QA } from "@/catalog/test-utils";
import { LIBRARY_KEY } from "@/commerce/api";
import { useResetCommerce } from "@/commerce/useCart";
import { MySessionPage } from "@/pages/MySessionPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { mockApi } from "@/test/api";
import { HISTORY_KEY, PROFILE_KEY } from "./api";

const perfil = (nome: string, esconder = false): Profile => ({
  usuario: "qa_user",
  email: null,
  nome_exibicao: nome,
  bio: "",
  tem_avatar: false,
  membro_desde: "2026-01-10T12:00:00.000Z",
  preferencias: { ofertas_email: false, avisos: true, esconder_18: esconder, perfil_publico: false },
  contagem: { biblioteca: 0, lista_desejos: 0, pedidos: 0 },
});

const auth = (id: string): AuthValue => ({
  status: "logado",
  me: { ...ME_QA, sessao: { ...ME_QA.sessao, id } },
  login: vi.fn(),
  logout: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Reset() {
  useResetCommerce();
  return null;
}

describe("cache do perfil", () => {
  test("trocar de sessão descarta o perfil e o histórico em cache", () => {
    const client = new QueryClient();
    client.setQueryData(PROFILE_KEY, perfil("Ana"));
    client.setQueryData([...HISTORY_KEY, 1, "data", "desc"], { itens: [] });
    const ui = (id: string) => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth(id)}>
          <Reset />
        </AuthContext.Provider>
      </QueryClientProvider>
    );
    const { rerender } = render(ui("a"));
    expect(client.getQueryData(PROFILE_KEY)).toBeDefined();
    rerender(ui("b"));
    expect(client.getQueryData(PROFILE_KEY)).toBeUndefined();
    expect(client.getQueryData([...HISTORY_KEY, 1, "data", "desc"])).toBeUndefined();
  });

  test("resetar os dados de teste remove do cache perfil, histórico e biblioteca", async () => {
    mockApi({ "POST /test/reset": { status: 200, body: {} } });
    const client = new QueryClient();
    client.setQueryData(PROFILE_KEY, perfil("Ana"));
    client.setQueryData([...HISTORY_KEY, 1, "data", "desc"], { itens: [] });
    client.setQueryData([...LIBRARY_KEY, "x"], { itens: [] });
    render(
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth("a")}>
          <MemoryRouter>
            <MySessionPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Resetar/ }));
    await screen.findByRole("status");
    expect(client.getQueryData(PROFILE_KEY)).toBeUndefined();
    expect(client.getQueryData([...HISTORY_KEY, 1, "data", "desc"])).toBeUndefined();
    expect(client.getQueryData([...LIBRARY_KEY, "x"])).toBeUndefined();
  });

  test("outra sessão remonta o formulário e os toggles com o perfil novo", async () => {
    let atual = perfil("Ana");
    mockApi({
      "GET /profile": () => ({ status: 200, body: atual }),
      "GET /profile/history?pagina=1&ordem=data&direcao=desc": {
        status: 200,
        body: { itens: [], pagina: 1, por_pagina: 10, total: 0, total_paginas: 0 },
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    client.setQueryData([...HISTORY_KEY, 1, "data", "desc"], {
      itens: [],
      pagina: 1,
      por_pagina: 10,
      total: 0,
      total_paginas: 0,
    });
    const ui = (id: string) => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth(id)}>
          <MemoryRouter>
            <Routes>
              <Route path="*" element={<ProfilePage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );
    const { rerender } = render(ui("a"));
    expect(await screen.findByLabelText("Nome de exibição")).toHaveValue("Ana");
    atual = perfil("Bia", true);
    client.setQueryData(PROFILE_KEY, atual);
    rerender(ui("b"));
    expect(await screen.findByDisplayValue("Bia")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /18/ })).toHaveAttribute("aria-checked", "true");
  });

  test("ProfilePage relê o perfil a cada abertura (cache velho não vale)", async () => {
    let nome = "Ana";
    const f = mockApi({
      "GET /profile": () => ({ status: 200, body: perfil(nome) }),
      "GET /profile/history?pagina=1&ordem=data&direcao=desc": {
        status: 200,
        body: { itens: [], pagina: 1, por_pagina: 10, total: 0, total_paginas: 0 },
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const ui = () => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth("a")}>
          <MemoryRouter>
            <ProfilePage />
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );
    const a = render(ui());
    expect(await screen.findByDisplayValue("Ana")).toBeInTheDocument();
    a.unmount();
    nome = "Bia";
    render(ui());
    expect(await screen.findByDisplayValue("Bia")).toBeInTheDocument();
    expect(f.mock.calls.filter(([u]) => u === "/api/profile").length).toBe(2);
  });
});
