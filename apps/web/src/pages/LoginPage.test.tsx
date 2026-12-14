import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, test, vi } from "vitest";
import { ApiError } from "@/api/client";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { LoginPage } from "./LoginPage";

function renderLogin(path = "/login", auth: Partial<AuthValue> = {}) {
  const value: AuthValue = {
    status: "anonimo",
    me: null,
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    ...auth,
  };
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>página inicial</p>} />
          <Route path="/minha-sessao" element={<p>destino</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return value;
}

describe("LoginPage", () => {
  test("mostra usuários de teste e senha", () => {
    renderLogin();
    const bloco = screen.getByTestId("login-usuarios-teste");
    expect(bloco).toHaveTextContent("qa_user");
    expect(bloco).toHaveTextContent("auth_bug_user");
    expect(bloco).toHaveTextContent("resilience_bug_user");
    expect(bloco).toHaveTextContent("gamebug123");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" })).toHaveAttribute(
      "href",
      "/esqueci-senha",
    );
    expect(screen.getByRole("link", { name: "Criar conta" })).toHaveAttribute("href", "/cadastro");
  });

  test("erro 401 aparece em role=alert", async () => {
    const login = vi.fn().mockRejectedValue(
      new ApiError(401, {
        type: "about:blank",
        title: "Não autenticado",
        status: 401,
        detail: "Usuário ou senha inválidos.",
      }),
    );
    renderLogin("/login", { login });
    await userEvent.type(screen.getByLabelText("Usuário ou e-mail"), "qa_user");
    await userEvent.type(screen.getByLabelText("Senha"), "errada");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Usuário ou senha inválidos.");
  });

  test("campos vazios mostram erro sem chamar a API", async () => {
    const auth = renderLogin();
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Informe o usuário ou e-mail.")).toBeInTheDocument();
    expect(screen.getByText("Informe a senha.")).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  test("envia seed quando preenchida, e não envia vazia", async () => {
    const auth = renderLogin();
    await userEvent.type(screen.getByTestId("login-usuario"), "chaos_user");
    await userEvent.type(screen.getByTestId("login-senha"), "gamebug123");
    await userEvent.click(screen.getByText("Opções de teste"));
    await userEvent.type(screen.getByLabelText("Seed (só chaos_user e unstable_user)"), "suite-01");
    await userEvent.click(screen.getByTestId("login-entrar"));
    expect(auth.login).toHaveBeenCalledWith("chaos_user", "gamebug123", "suite-01");
  });

  test("sem seed, chama login sem seed e vai para a home", async () => {
    const auth = renderLogin();
    await userEvent.type(screen.getByTestId("login-usuario"), "qa_user");
    await userEvent.type(screen.getByTestId("login-senha"), "gamebug123");
    await userEvent.click(screen.getByTestId("login-entrar"));
    expect(auth.login).toHaveBeenCalledWith("qa_user", "gamebug123", undefined);
    expect(await screen.findByText("página inicial")).toBeInTheDocument();
  });

  test("sucesso navega para ?volta=", async () => {
    renderLogin("/login?volta=/minha-sessao");
    await userEvent.type(screen.getByTestId("login-usuario"), "qa_user");
    await userEvent.type(screen.getByTestId("login-senha"), "gamebug123");
    await userEvent.click(screen.getByTestId("login-entrar"));
    expect(await screen.findByText("destino")).toBeInTheDocument();
  });

  test.each([
    "//evil.test",
    "/%5Cevil.test",
    "/%09/evil.test",
    "https://evil.test",
    "//[",
    "/%5Cexa%20mple.com",
    "//a%20b",
  ])("?volta=%s (fora do site) é ignorado", async (volta) => {
    renderLogin(`/login?volta=${volta}`);
    await userEvent.type(screen.getByTestId("login-usuario"), "qa_user");
    await userEvent.type(screen.getByTestId("login-senha"), "gamebug123");
    await userEvent.click(screen.getByTestId("login-entrar"));
    expect(await screen.findByText("página inicial")).toBeInTheDocument();
  });

  test("?confirmado=1 mostra a confirmação da conta", () => {
    renderLogin("/login?confirmado=1");
    expect(screen.getByRole("status")).toHaveTextContent("Conta confirmada. Entre com seu e-mail e senha.");
  });

  test("o usuário vai para a API exatamente como digitado (sem aparar espaços)", async () => {
    const auth = renderLogin();
    await userEvent.type(screen.getByTestId("login-usuario"), " qa_user ");
    await userEvent.type(screen.getByTestId("login-senha"), "gamebug123");
    await userEvent.click(screen.getByTestId("login-entrar"));
    expect(auth.login).toHaveBeenCalledWith(" qa_user ", "gamebug123", undefined);
  });
});
