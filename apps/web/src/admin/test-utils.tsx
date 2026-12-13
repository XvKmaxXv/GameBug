import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { App } from "@/App";

/** `GET /admin/me` logado, para montar as telas do admin nos testes. */
export const ADMIN_ME = {
  "GET /admin/me": { status: 200, body: { usuario: "admin", expira_em: "2026-12-13T20:00:00.000Z" } },
};

/** Monta o app inteiro em `path` (tela de computador) e devolve uma função com o local atual (caminho + query). */
export function renderAdmin(path: string) {
  // Tela de computador: a navegação do admin fica sempre à mostra.
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  let local = "";
  function LocationSpy() {
    const location = useLocation();
    local = `${location.pathname}${location.search}`;
    return null;
  }
  const result = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
        <LocationSpy />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, local: () => local };
}
