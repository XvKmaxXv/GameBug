import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem, sentBody } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

const bug = (codigo: string, area: string, sintoma: string, escopo: "sessao" | "conta" = "sessao") => ({
  codigo,
  area,
  tipo: "funcional",
  severidade: "media",
  descricao: `descrição de ${codigo}`,
  sintoma,
  frontend: false,
  escopo,
  pacotes: [],
});

const BUGS = {
  status: 200,
  body: {
    total: 4,
    sorteaveis: 3,
    itens: [
      bug("CHK_TOTAL_CENTAVO", "checkout", "O total erra um centavo"),
      bug("CHK_CUPOM_DUPLO", "checkout", "O cupom vale duas vezes"),
      bug("CAT_BUSCA_VAZIA", "catalogo", "A busca não acha nada"),
      bug("AUTH_CONTA_X", "autenticacao", "A conta faz algo", "conta"),
    ],
    seeds_conhecidas: { valem: true, chaos_bug_count: 5, itens: [] },
  },
};

const PACKS = {
  status: 200,
  body: {
    fixos: [{ nome: "checkout", usuario: "checkout_user", bugs: ["CHK_CUPOM_DUPLO", "CHK_TOTAL_CENTAVO"] }],
    proprios: [
      {
        nome: "meu_pacote",
        bugs: ["CAT_BUSCA_VAZIA"],
        usuarios: ["cenario_1"],
        criado_em: "2026-03-10T02:30:00.000Z",
      },
    ],
  },
};

afterEach(() => vi.unstubAllGlobals());

async function abrir(rotas: Parameters<typeof mockApi>[0] = {}) {
  const fetchMock = mockApi({ ...ADMIN_ME, "GET /admin/packs": PACKS, "GET /admin/bugs": BUGS, ...rotas });
  renderAdmin("/admin/pacotes");
  await screen.findByTestId("admin-pacotes-proprios");
  return fetchMock;
}

const chamada = (fetchMock: ReturnType<typeof mockApi>, metodo: string, url: string) =>
  fetchMock.mock.calls.findIndex(([u, init]) => u === url && (init?.method ?? "GET") === metodo);

const proprio = () => within(screen.getByTestId("admin-pacotes-proprios")).getByTestId("admin-pacote-linha");

describe("admin: pacotes", () => {
  test("os fixos sem Editar nem Excluir, os próprios com", async () => {
    await abrir();
    const fixos = screen.getByTestId("admin-pacotes-fixos");
    const linha = within(fixos).getByTestId("admin-pacote-linha");
    expect(linha).toHaveTextContent("checkout");
    expect(linha).toHaveTextContent("checkout_user");
    expect(linha).toHaveTextContent("2");
    expect(within(fixos).queryByTestId("admin-pacote-editar")).not.toBeInTheDocument();
    expect(within(fixos).queryByTestId("admin-pacote-excluir")).not.toBeInTheDocument();

    expect(proprio()).toHaveTextContent("meu_pacote");
    expect(proprio()).toHaveTextContent("cenario_1");
    expect(proprio()).toHaveTextContent("09/03/2026 23:30:00");
    expect(within(proprio()).getByTestId("admin-pacote-editar")).toBeInTheDocument();
    expect(within(proprio()).getByTestId("admin-pacote-excluir")).toBeInTheDocument();
  });

  test("criar: nome, busca, marcar e salvar manda o corpo e relê a lista", async () => {
    const fetchMock = await abrir({ "POST /admin/packs": { status: 201, body: PACKS.body.proprios[0] } });
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    await userEvent.type(await screen.findByTestId("admin-pacote-nome"), "meu_pacote");
    await userEvent.type(screen.getByTestId("admin-pacote-busca"), "centavo");
    const caixas = screen.getAllByTestId("admin-pacote-bug");
    expect(caixas).toHaveLength(1);
    await userEvent.click(screen.getByRole("checkbox", { name: /CHK_TOTAL_CENTAVO/ }));
    expect(screen.getByText("1 selecionado")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("admin-pacote-salvar"));

    await waitFor(() => expect(chamada(fetchMock, "POST", "/api/admin/packs")).toBeGreaterThan(-1));
    expect(sentBody(fetchMock, chamada(fetchMock, "POST", "/api/admin/packs"))).toEqual({
      nome: "meu_pacote",
      bugs: ["CHK_TOTAL_CENTAVO"],
    });
    await waitFor(() => expect(screen.queryByTestId("admin-pacote-nome")).not.toBeInTheDocument());
    const leituras = fetchMock.mock.calls.filter(([u, init]) => u === "/api/admin/packs" && !init?.method);
    expect(leituras.length).toBeGreaterThanOrEqual(2);
  });

  test("as caixas vêm agrupadas por área, sem os bugs de escopo conta", async () => {
    await abrir();
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    await screen.findByTestId("admin-pacote-nome");
    expect(screen.getAllByTestId("admin-pacote-bug")).toHaveLength(3);
    expect(screen.queryByRole("checkbox", { name: /AUTH_CONTA_X/ })).not.toBeInTheDocument();
    const checkout = screen.getByRole("group", { name: "checkout" });
    expect(within(checkout).getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("group", { name: "catalogo" })).toBeInTheDocument();
  });

  test("o 409 do nome repetido aparece no alerta", async () => {
    await abrir({ "POST /admin/packs": problem(409, "Já existe um pacote com esse nome.") });
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    await userEvent.type(await screen.findByTestId("admin-pacote-nome"), "checkout_x");
    await userEvent.click(screen.getByRole("checkbox", { name: /CHK_CUPOM_DUPLO/ }));
    await userEvent.click(screen.getByTestId("admin-pacote-salvar"));
    expect(await screen.findByTestId("admin-pacote-erro")).toHaveTextContent(
      "Já existe um pacote com esse nome.",
    );
    expect(screen.getByTestId("admin-pacote-erro")).toHaveAttribute("role", "alert");
  });

  test("sem bug marcado não chama a API", async () => {
    const fetchMock = await abrir();
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    await userEvent.type(await screen.findByTestId("admin-pacote-nome"), "vazio_x");
    await userEvent.click(screen.getByTestId("admin-pacote-salvar"));
    expect(await screen.findByTestId("admin-pacote-erro")).toHaveTextContent("escolha pelo menos 1 bug");
    expect(chamada(fetchMock, "POST", "/api/admin/packs")).toBe(-1);
  });

  test("editar manda PUT só com os bugs, com o nome fixo", async () => {
    const fetchMock = await abrir({
      "PUT /admin/packs/meu_pacote": { status: 200, body: PACKS.body.proprios[0] },
    });
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-editar"));
    const nome = await screen.findByTestId("admin-pacote-nome");
    expect(nome).toHaveValue("meu_pacote");
    expect(nome).toHaveAttribute("readonly");
    expect(nome).toHaveClass("read-only:text-slate-400");
    expect(nome).toHaveAccessibleDescription("O nome não muda na edição.");
    expect(screen.getByRole("checkbox", { name: /CAT_BUSCA_VAZIA/ })).toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: /CHK_TOTAL_CENTAVO/ }));
    await userEvent.click(screen.getByTestId("admin-pacote-salvar"));

    await waitFor(() => expect(chamada(fetchMock, "PUT", "/api/admin/packs/meu_pacote")).toBeGreaterThan(-1));
    expect(sentBody(fetchMock, chamada(fetchMock, "PUT", "/api/admin/packs/meu_pacote"))).toEqual({
      bugs: ["CAT_BUSCA_VAZIA", "CHK_TOTAL_CENTAVO"],
    });
  });

  test("na edição, a busca não esconde as caixas já marcadas", async () => {
    await abrir();
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-editar"));
    await userEvent.type(await screen.findByTestId("admin-pacote-busca"), "centavo");
    expect(screen.getByRole("checkbox", { name: /CHK_TOTAL_CENTAVO/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /CAT_BUSCA_VAZIA/ })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: /CHK_CUPOM_DUPLO/ })).toBeNull();
  });

  test("Cancelar fecha o formulário sem chamar a API", async () => {
    const fetchMock = await abrir();
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    await userEvent.click(await screen.findByTestId("admin-pacote-cancelar"));
    expect(screen.queryByTestId("admin-pacote-nome")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
  });

  test("excluir: o alertdialog com o foco em Confirmar e o DELETE", async () => {
    const fetchMock = await abrir({ "DELETE /admin/packs/meu_pacote": { status: 204 } });
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-excluir"));
    const dialogo = screen.getByRole("alertdialog");
    expect(dialogo).toHaveTextContent("Excluir o pacote meu_pacote?");
    expect(screen.getByTestId("admin-confirmar")).toHaveFocus();
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    await waitFor(() =>
      expect(chamada(fetchMock, "DELETE", "/api/admin/packs/meu_pacote")).toBeGreaterThan(-1),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  test("Cancelar a exclusão não chama a API", async () => {
    const fetchMock = await abrir();
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-excluir"));
    await userEvent.click(screen.getByTestId("admin-confirmar-cancelar"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(chamada(fetchMock, "DELETE", "/api/admin/packs/meu_pacote")).toBe(-1);
  });

  test("o 409 de pacote em uso aparece no alerta", async () => {
    await abrir({ "DELETE /admin/packs/meu_pacote": problem(409, "Pacote em uso por cenario_1.") });
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-excluir"));
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    expect(await screen.findByTestId("admin-pacote-erro")).toHaveTextContent("Pacote em uso por cenario_1.");
  });

  test("depois de excluir, o foco volta ao título da página (o botão sumiu)", async () => {
    await abrir({ "DELETE /admin/packs/meu_pacote": { status: 204 } });
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-excluir"));
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  test("o erro da exclusão não some se o formulário abre no meio dela", async () => {
    const fetchMock = await abrir();
    const base = fetchMock.getMockImplementation()!;
    let soltar: () => void = () => {};
    fetchMock.mockImplementation(async (u: string, init: RequestInit = {}) => {
      if (init.method === "DELETE") {
        await new Promise<void>((resolve) => (soltar = resolve));
        return new Response(
          JSON.stringify({
            type: "about:blank",
            title: "Erro",
            status: 409,
            detail: "Pacote em uso por cenario_1.",
          }),
          { status: 409, headers: { "content-type": "application/problem+json" } },
        );
      }
      return base(u, init);
    });
    await userEvent.click(within(proprio()).getByTestId("admin-pacote-excluir"));
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    await userEvent.click(screen.getByTestId("admin-pacote-novo"));
    soltar();
    expect(await screen.findByTestId("admin-pacote-erro")).toHaveTextContent("Pacote em uso por cenario_1.");
  });
});
