import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem, sentBody } from "@/test/api";
import { ConfirmPage } from "./ConfirmPage";
import { ForgotPasswordPage } from "./ForgotPasswordPage";
import { RegisterPage } from "./RegisterPage";
import { ResetPasswordPage } from "./ResetPasswordPage";

function Onde() {
  const l = useLocation();
  return <p data-testid="onde">{`${l.pathname}${l.search}`}</p>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/cadastro" element={<RegisterPage />} />
        <Route path="/confirmar" element={<ConfirmPage />} />
        <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

async function preencherCadastro(senha = "segredo123", confirmacao = senha) {
  await userEvent.type(screen.getByLabelText("Nome"), "Ana Teste");
  await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.test");
  await userEvent.type(screen.getByLabelText("Senha"), senha);
  await userEvent.type(screen.getByLabelText("Confirmar senha"), confirmacao);
  await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
}

describe("RegisterPage", () => {
  test("422 mostra erro no campo", async () => {
    mockApi({
      "POST /auth/register": problem(422, "Os dados enviados são inválidos.", [
        { campo: "senha", mensagem: "A senha precisa ter pelo menos um número." },
      ]),
    });
    renderAt("/cadastro");
    await preencherCadastro("semnumero");
    const erro = await screen.findByText("A senha precisa ter pelo menos um número.");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Senha").getAttribute("aria-describedby")?.split(" ")).toContain(erro.id);
  });

  test("409 em role=alert", async () => {
    mockApi({ "POST /auth/register": problem(409, "Este e-mail já está cadastrado.") });
    renderAt("/cadastro");
    await preencherCadastro();
    expect(await screen.findByRole("alert")).toHaveTextContent("Este e-mail já está cadastrado.");
  });

  test("confirmação diferente não chama a API", async () => {
    const api = mockApi({});
    renderAt("/cadastro");
    await preencherCadastro("segredo123", "outra1234");
    expect(await screen.findByText("As senhas não conferem.")).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
  });

  test("sucesso vai para /confirmar com o e-mail", async () => {
    const api = mockApi({
      "POST /auth/register": { status: 201, body: { email: "ana@exemplo.test", status: "pendente" } },
    });
    renderAt("/cadastro");
    await preencherCadastro();
    expect(await screen.findByRole("heading", { name: "Confirmar cadastro" })).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@exemplo.test");
    expect(sentBody(api, 0)).toEqual({ nome: "Ana Teste", email: "ana@exemplo.test", senha: "segredo123" });
  });
});

describe("ConfirmPage", () => {
  test("?token confirma sozinha e vai ao login", async () => {
    const api = mockApi({
      "POST /auth/confirm": { status: 200, body: { email: "a@b.test", status: "ativa" } },
    });
    renderAt("/confirmar?token=abc");
    expect(await screen.findByTestId("onde")).toHaveTextContent("/login?confirmado=1");
    expect(sentBody(api, 0)).toEqual({ token: "abc" });
  });

  test("código errado mostra o 422", async () => {
    mockApi({ "POST /auth/confirm": problem(422, "Código inválido ou expirado.") });
    renderAt("/confirmar?email=ana%40exemplo.test");
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@exemplo.test");
    await userEvent.type(screen.getByLabelText("Código"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Código inválido ou expirado.");
  });

  test("reenviar código mostra a confirmação do envio", async () => {
    const api = mockApi({ "POST /auth/confirm/resend": { status: 202 } });
    renderAt("/confirmar?email=ana%40exemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Reenviar código" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Se a conta estiver pendente, enviamos um novo código.",
    );
    expect(sentBody(api, 0)).toEqual({ email: "ana@exemplo.test" });
  });
});

describe("ForgotPasswordPage", () => {
  test("mostra a mensagem fixa", async () => {
    mockApi({
      "POST /auth/password/forgot": {
        status: 202,
        body: { mensagem: "Se o e-mail estiver cadastrado, enviaremos as instruções." },
      },
    });
    renderAt("/esqueci-senha");
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Enviar instruções" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Se o e-mail estiver cadastrado, enviaremos as instruções.",
    );
  });
});

describe("ResetPasswordPage", () => {
  test("senha fraca → erro no campo", async () => {
    mockApi({
      "POST /auth/password/reset": problem(422, "Os dados enviados são inválidos.", [
        { campo: "nova_senha", mensagem: "A senha precisa ter pelo menos um número." },
      ]),
    });
    renderAt("/redefinir-senha?token=tk");
    expect(screen.queryByLabelText("Código")).toBeNull();
    await userEvent.type(screen.getByLabelText("Nova senha"), "semnumero");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(await screen.findByText("A senha precisa ter pelo menos um número.")).toBeInTheDocument();
  });

  test("por código: envia e-mail, código e nova senha e mostra o sucesso", async () => {
    const api = mockApi({
      "POST /auth/password/reset": { status: 200, body: { email: "ana@exemplo.test" } },
    });
    renderAt("/redefinir-senha");
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.test");
    await userEvent.type(screen.getByLabelText("Código"), "123456");
    await userEvent.type(screen.getByLabelText("Nova senha"), "novaSenha9");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Senha alterada. Entre com a nova senha.");
    expect(sentBody(api, 0)).toEqual({
      email: "ana@exemplo.test",
      codigo: "123456",
      nova_senha: "novaSenha9",
    });
  });
});
