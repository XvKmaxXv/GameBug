import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

const ID_1 = "11111111-aaaa-4bbb-8ccc-000000000001";
const ID_2 = "22222222-aaaa-4bbb-8ccc-000000000002";

const linha = (id: string, extra: object = {}) => ({
  id,
  usuario: "qa_user",
  inicio: "2026-03-10T02:30:00.000Z",
  ultimo_acesso: "2026-03-10T03:15:20.000Z",
  seed: null,
  bugs: 0,
  status: "ativa",
  motivo: null,
  ...extra,
});

const pagina = (n: number, total: number, itens = [linha(ID_1)]) => ({
  status: 200,
  body: { itens, pagina: n, por_pagina: 20, total },
});

const USERS = {
  status: 200,
  body: {
    fixos: [
      { usuario: "qa_user", tipo: "qa", pacote: null },
      { usuario: "chaos_user", tipo: "chaos", pacote: null },
    ],
    proprios: [
      { usuario: "cenario_1", pacote: "p1", criado_em: "2026-03-01T12:00:00.000Z", ultima_sessao: null },
    ],
    contas: [],
  },
};

afterEach(() => vi.unstubAllGlobals());

const chamadas = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith("/api/admin/sessions"));

describe("admin: lista de sessões", () => {
  test("mostra as linhas com as datas em Brasília", async () => {
    const fetchMock = mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 2, [
        linha(ID_1),
        linha(ID_2, {
          usuario: "chaos_user",
          seed: "cat-0005",
          bugs: 5,
          status: "encerrada",
          motivo: "logout",
        }),
      ]),
    });
    renderAdmin("/admin/sessoes");
    const tabela = await screen.findByTestId("admin-sessoes-tabela");
    const linhas = await within(tabela).findAllByTestId("admin-sessao-linha");
    expect(linhas).toHaveLength(2);
    expect(within(linhas[0]!).getByRole("link", { name: "11111111" })).toHaveAttribute(
      "href",
      `/admin/sessoes/${ID_1}`,
    );
    expect(linhas[0]).toHaveTextContent("09/03/2026 23:30:00");
    expect(linhas[0]).toHaveTextContent("10/03/2026 00:15:20");
    expect(linhas[1]).toHaveTextContent("chaos_user");
    expect(linhas[1]).toHaveTextContent("cat-0005");
    expect(linhas[1]).toHaveTextContent("encerrada");
    expect(linhas[1]).toHaveTextContent("logout");
    expect(screen.getByTestId("admin-sessoes-pagina")).toHaveTextContent("Página 1 de 1");
    expect(chamadas(fetchMock)).toEqual(["/api/admin/sessions?pagina=1"]);
  });

  test("os 4 filtros e Filtrar vão para a URL e para a chamada", async () => {
    const fetchMock = mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 1),
      "GET /admin/sessions?usuario=qa_user&seed=s1&de=2026-03-09&ate=2026-03-10&pagina=1": pagina(1, 1),
    });
    const { local } = renderAdmin("/admin/sessoes");
    await screen.findAllByTestId("admin-sessao-linha");

    await userEvent.type(screen.getByLabelText("Usuário"), "qa_user");
    await userEvent.type(screen.getByLabelText("Seed"), "s1");
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-03-09" } });
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-03-10" } });
    await userEvent.click(screen.getByRole("button", { name: "Filtrar" }));

    await waitFor(() =>
      expect(chamadas(fetchMock)).toContain(
        "/api/admin/sessions?usuario=qa_user&seed=s1&de=2026-03-09&ate=2026-03-10&pagina=1",
      ),
    );
    expect(local()).toBe("/admin/sessoes?usuario=qa_user&seed=s1&de=2026-03-09&ate=2026-03-10&pagina=1");
  });

  test("filtros vazios ficam fora da chamada e Limpar volta ao começo", async () => {
    const fetchMock = mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 1),
      "GET /admin/sessions?seed=s1&pagina=1": pagina(1, 1),
    });
    const { local } = renderAdmin("/admin/sessoes?usuario=&seed=s1&de=");
    await screen.findAllByTestId("admin-sessao-linha");
    expect(chamadas(fetchMock)).toEqual(["/api/admin/sessions?seed=s1&pagina=1"]);
    expect(screen.getByLabelText("Seed")).toHaveValue("s1");

    await userEvent.click(screen.getByRole("button", { name: "Limpar" }));
    await waitFor(() => expect(local()).toBe("/admin/sessoes"));
    expect(screen.getByLabelText("Seed")).toHaveValue("");
    await waitFor(() => expect(chamadas(fetchMock)).toContain("/api/admin/sessions?pagina=1"));
  });

  test("o combobox de usuário tem os fixos e os próprios", async () => {
    mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 1),
    });
    renderAdmin("/admin/sessoes");
    const campo = await screen.findByRole("combobox", { name: "Usuário" });
    expect(campo).toHaveAttribute("data-testid", "admin-sessoes-filtro-usuario");
    const lista = document.getElementById(campo.getAttribute("list")!)!;
    await waitFor(() => {
      const valores = [...lista.querySelectorAll("option")].map((o) => o.getAttribute("value"));
      expect(valores).toEqual(expect.arrayContaining(["qa_user", "chaos_user", "cenario_1"]));
    });
  });

  test("Próxima vai à página 2 e fica desabilitado na última", async () => {
    const fetchMock = mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 25),
      "GET /admin/sessions?pagina=2": pagina(2, 25, [linha(ID_2)]),
    });
    const { local } = renderAdmin("/admin/sessoes");
    await screen.findAllByTestId("admin-sessao-linha");
    expect(screen.getByTestId("admin-sessoes-pagina")).toHaveTextContent("Página 1 de 2");
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Próxima" }));
    await waitFor(() =>
      expect(screen.getByTestId("admin-sessoes-pagina")).toHaveTextContent("Página 2 de 2"),
    );
    expect(local()).toBe("/admin/sessoes?pagina=2");
    expect(chamadas(fetchMock)).toContain("/api/admin/sessions?pagina=2");
    expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeEnabled();
  });

  test("clicar na linha abre o detalhe", async () => {
    mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?pagina=1": pagina(1, 1),
    });
    const { local } = renderAdmin("/admin/sessoes");
    const [primeira] = await screen.findAllByTestId("admin-sessao-linha");
    await userEvent.click(within(primeira!).getByText("qa_user"));
    await waitFor(() => expect(local()).toBe(`/admin/sessoes/${ID_1}`));
  });

  test("um 422 mostra o detail num alerta", async () => {
    mockApi({
      ...ADMIN_ME,
      "GET /admin/users": USERS,
      "GET /admin/sessions?de=2026-03-10&ate=2026-03-09&pagina=1": problem(
        422,
        "A data inicial não pode ser depois da final.",
      ),
    });
    renderAdmin("/admin/sessoes?de=2026-03-10&ate=2026-03-09");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A data inicial não pode ser depois da final.",
    );
  });
});
