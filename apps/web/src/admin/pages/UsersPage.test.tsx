import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem, sentBody } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

const USERS = {
  status: 200,
  body: {
    fixos: [
      { usuario: "qa_user", tipo: "qa", pacote: null },
      { usuario: "checkout_user", tipo: "fixed", pacote: "checkout" },
    ],
    proprios: [
      {
        usuario: "cenario_1",
        pacote: "meu_pacote",
        criado_em: "2026-03-10T02:30:00.000Z",
        ultima_sessao: null,
      },
    ],
    contas: [{ email: "ana@exemplo.test", status: "ativa", criado_em: "2026-03-01T12:00:00.000Z" }],
  },
};

const PACKS = {
  status: 200,
  body: {
    fixos: [{ nome: "checkout", usuario: "checkout_user", bugs: ["CHK_TOTAL_CENTAVO"] }],
    proprios: [
      {
        nome: "meu_pacote",
        bugs: ["CHK_TOTAL_CENTAVO"],
        usuarios: ["cenario_1"],
        criado_em: "2026-03-10T02:30:00.000Z",
      },
    ],
  },
};

afterEach(() => vi.unstubAllGlobals());

async function abrir(rotas: Parameters<typeof mockApi>[0] = {}) {
  const fetchMock = mockApi({ ...ADMIN_ME, "GET /admin/users": USERS, "GET /admin/packs": PACKS, ...rotas });
  renderAdmin("/admin/usuarios");
  await screen.findByTestId("admin-usuarios-proprios");
  await within(screen.getByTestId("admin-usuario-pacote")).findByRole("option", { name: "meu_pacote" });
  return fetchMock;
}

const chamada = (fetchMock: ReturnType<typeof mockApi>, metodo: string, url: string) =>
  fetchMock.mock.calls.findIndex(([u, init]) => u === url && (init?.method ?? "GET") === metodo);

const secao = (testid: string) => screen.getByTestId(testid);

describe("admin: usuários", () => {
  test("as três seções e a nota", async () => {
    await abrir();
    const fixos = secao("admin-usuarios-fixos");
    expect(within(fixos).getAllByTestId("admin-usuario-linha")).toHaveLength(2);
    expect(fixos).toHaveTextContent("checkout_user");
    expect(fixos).toHaveTextContent("fixed");
    expect(within(fixos).queryByTestId("admin-usuario-excluir")).not.toBeInTheDocument();

    const proprios = secao("admin-usuarios-proprios");
    expect(proprios).toHaveTextContent("cenario_1");
    expect(proprios).toHaveTextContent("meu_pacote");
    expect(proprios).toHaveTextContent("09/03/2026 23:30:00");

    const contas = secao("admin-usuarios-contas");
    expect(contas).toHaveTextContent("ana@exemplo.test");
    expect(contas).toHaveTextContent("ativa");
    expect(within(contas).queryByTestId("admin-usuario-excluir")).not.toBeInTheDocument();

    expect(
      screen.getByText(
        "Entra com a senha comum dos usuários de teste. Não aparece na lista do login do site.",
      ),
    ).toBeInTheDocument();
  });

  test("o select Pacote tem os fixos e os próprios", async () => {
    await abrir();
    const select = screen.getByRole("combobox", { name: "Pacote" });
    const opcoes = within(select)
      .getAllByRole("option")
      .map((o) => o.getAttribute("value"));
    expect(opcoes).toEqual(expect.arrayContaining(["checkout", "meu_pacote"]));
  });

  test("criar manda {usuario, pacote} e relê a lista", async () => {
    const fetchMock = await abrir({
      "POST /admin/users": {
        status: 201,
        body: {
          usuario: "novo_x",
          pacote: "checkout",
          criado_em: "2026-03-10T03:00:00.000Z",
          ultima_sessao: null,
        },
      },
    });
    await userEvent.type(screen.getByTestId("admin-usuario-nome"), "novo_x");
    await userEvent.selectOptions(screen.getByTestId("admin-usuario-pacote"), "checkout");
    await userEvent.click(screen.getByTestId("admin-usuario-criar"));
    await waitFor(() => expect(chamada(fetchMock, "POST", "/api/admin/users")).toBeGreaterThan(-1));
    expect(sentBody(fetchMock, chamada(fetchMock, "POST", "/api/admin/users"))).toEqual({
      usuario: "novo_x",
      pacote: "checkout",
    });
    await waitFor(() => expect(screen.getByTestId("admin-usuario-nome")).toHaveValue(""));
    const leituras = fetchMock.mock.calls.filter(([u, init]) => u === "/api/admin/users" && !init?.method);
    expect(leituras.length).toBeGreaterThanOrEqual(2);
  });

  test("o 409 aparece no alerta", async () => {
    await abrir({ "POST /admin/users": problem(409, "Já existe um usuário com esse nome.") });
    await userEvent.type(screen.getByTestId("admin-usuario-nome"), "qa_user");
    await userEvent.selectOptions(screen.getByTestId("admin-usuario-pacote"), "checkout");
    await userEvent.click(screen.getByTestId("admin-usuario-criar"));
    const erro = await screen.findByTestId("admin-usuario-erro");
    expect(erro).toHaveTextContent("Já existe um usuário com esse nome.");
    expect(erro).toHaveAttribute("role", "alert");
  });

  test("sem pacote escolhido não chama a API", async () => {
    const fetchMock = await abrir();
    await userEvent.type(screen.getByTestId("admin-usuario-nome"), "novo_x");
    await userEvent.click(screen.getByTestId("admin-usuario-criar"));
    expect(await screen.findByTestId("admin-usuario-erro")).toHaveTextContent("pacote é obrigatório");
    expect(chamada(fetchMock, "POST", "/api/admin/users")).toBe(-1);
  });

  test("excluir só nos próprios, com confirmação", async () => {
    const fetchMock = await abrir({ "DELETE /admin/users/cenario_1": { status: 204 } });
    const botoes = screen.getAllByTestId("admin-usuario-excluir");
    expect(botoes).toHaveLength(1);

    await userEvent.click(botoes[0]!);
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Excluir o usuário cenario_1? As sessões abertas dele serão encerradas.",
    );
    await userEvent.click(screen.getByTestId("admin-confirmar-cancelar"));
    expect(chamada(fetchMock, "DELETE", "/api/admin/users/cenario_1")).toBe(-1);

    await userEvent.click(screen.getByTestId("admin-usuario-excluir"));
    expect(screen.getByTestId("admin-confirmar")).toHaveFocus();
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    await waitFor(() =>
      expect(chamada(fetchMock, "DELETE", "/api/admin/users/cenario_1")).toBeGreaterThan(-1),
    );
  });

  test("depois de excluir, o foco volta ao título da página (o botão sumiu)", async () => {
    await abrir({ "DELETE /admin/users/cenario_1": { status: 204 } });
    await userEvent.click(screen.getByTestId("admin-usuario-excluir"));
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });
});
