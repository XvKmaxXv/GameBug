import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SESSION_EXPIRED_EVENT } from "@/api/client";
import { mockApi } from "@/test/api";
import { AuthProvider, useAuth } from "./AuthProvider";
import { RequireAuth } from "./RequireAuth";

const ME = {
  usuario: { login: "qa_user", nome: "qa_user", tipo: "pre_cadastrado" },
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
  return <p data-testid="onde">{`${l.pathname}${l.search}`}</p>;
}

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
});
