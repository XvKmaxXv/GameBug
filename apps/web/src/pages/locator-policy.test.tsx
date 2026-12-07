import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { mockApi } from "@/test/api";
import { ConfirmPage } from "./ConfirmPage";
import { ForgotPasswordPage } from "./ForgotPasswordPage";
import { InboxMessagePage } from "./InboxMessagePage";
import { InboxPage } from "./InboxPage";
import { LOCATOR_POLICY } from "./locator-policy";
import { MySessionPage } from "./MySessionPage";
import { ProfilePage } from "./ProfilePage";
import { ResetPasswordPage } from "./ResetPasswordPage";

const auth: AuthValue = {
  status: "logado",
  me: {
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
  },
  login: vi.fn(),
  logout: vi.fn(),
};

const SEM_NADA: [string, () => JSX.Element][] = [
  ["/confirmar", () => <ConfirmPage />],
  ["/esqueci-senha", () => <ForgotPasswordPage />],
  ["/redefinir-senha", () => <ResetPasswordPage />],
  ["/inbox", () => <InboxPage />],
  ["/inbox/:id", () => <InboxMessagePage />],
  ["/minha-sessao", () => <MySessionPage />],
  ["/perfil", () => <ProfilePage />],
];

afterEach(() => vi.unstubAllGlobals());

describe("política de localizadores", () => {
  test("classificação das telas", () => {
    expect(LOCATOR_POLICY).toEqual({
      "/login": "com_testid",
      "/cadastro": "com_testid",
      cabecalho: "com_testid",
      "/confirmar": "sem_nada",
      "/esqueci-senha": "sem_nada",
      "/redefinir-senha": "sem_nada",
      "/inbox": "sem_nada",
      "/inbox/:id": "sem_nada",
      "/minha-sessao": "sem_nada",
      "/perfil": "sem_nada",
      "/lista-de-desejos": "com_testid",
      "/jogos": "com_testid",
      "/jogos/:slug": "sem_nada",
      "/carrinho": "com_testid",
      "/checkout": "sem_nada",
      "/pedidos": "com_testid",
      "/pedidos/:id": "com_testid",
      "/assinatura": "com_testid",
      "/biblioteca": "sem_nada",
      "/jogar/:slug": "sem_nada",
      "/player/index.html": "sem_nada",
      "/": "sem_nada",
    });
  });

  test.each(SEM_NADA)("%s não renderiza data-testid", (rota, Tela) => {
    expect(LOCATOR_POLICY[rota]).toBe("sem_nada");
    mockApi({});
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AuthContext.Provider value={auth}>
          <MemoryRouter>
            <Tela />
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    expect(container.querySelector("[data-testid]")).toBeNull();
  });
});
