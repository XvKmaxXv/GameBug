import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

const SCHEMA = {
  status: 200,
  body: {
    tabelas: [
      {
        nome: "test_sessions",
        descricao: "Sessões dos usuários de teste.",
        colunas: [
          { nome: "id", tipo: "uuid", nulo: false, padrao: null, descricao: null },
          {
            nome: "active_bugs",
            tipo: "text[]",
            nulo: true,
            padrao: "ARRAY[]::text[]",
            descricao: "Gabarito da sessão. Nunca é exposto fora do admin.",
          },
        ],
      },
    ],
    conexao: {
      host: "db",
      porta: 5432,
      banco: "gamebug",
      comando: "docker compose exec db psql -U gamebug -d gamebug",
    },
    exemplos: [
      {
        titulo: "Bugs ativos das sessões de uma seed",
        sql: "SELECT id, active_bugs FROM test_sessions WHERE seed = 'cat-0005';",
      },
    ],
  },
};

afterEach(() => vi.unstubAllGlobals());

async function abrir() {
  mockApi({ ...ADMIN_ME, "GET /admin/schema": SCHEMA });
  renderAdmin("/admin/banco");
  return screen.findByRole("button", { name: "test_sessions" });
}

describe("admin: banco", () => {
  test("a tabela começa recolhida e o botão mostra as colunas", async () => {
    const botao = await abrir();
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("active_bugs")).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    const tabela = screen.getByTestId("admin-banco-tabela");
    expect(tabela).toHaveTextContent("Sessões dos usuários de teste.");
    const linha = within(tabela).getByRole("row", { name: /active_bugs/ });
    expect(linha).toHaveTextContent("text[]");
    expect(linha).toHaveTextContent("sim");
    expect(linha).toHaveTextContent("ARRAY[]::text[]");
    expect(linha).toHaveTextContent("Gabarito da sessão.");
    for (const c of ["Nome", "Tipo", "Nulo", "Padrão", "Descrição"]) {
      expect(within(tabela).getByRole("columnheader", { name: c })).toBeInTheDocument();
    }

    await userEvent.click(botao);
    expect(screen.queryByText("active_bugs")).not.toBeInTheDocument();
  });

  test("o bloco de conexão sem senha", async () => {
    await abrir();
    const conexao = screen.getByTestId("admin-banco-conexao");
    expect(conexao).toHaveTextContent("Como conectar");
    expect(conexao).toHaveTextContent("db");
    expect(conexao).toHaveTextContent("5432");
    expect(conexao).toHaveTextContent("gamebug");
    expect(conexao).toHaveTextContent("docker compose exec db psql -U gamebug -d gamebug");
    expect(conexao).not.toHaveTextContent(/senha|password|PGPASSWORD/i);
  });

  test("os exemplos em pre", async () => {
    await abrir();
    const exemplos = screen.getByTestId("admin-banco-exemplos");
    expect(exemplos).toHaveTextContent("Bugs ativos das sessões de uma seed");
    const sql = within(exemplos).getByText(/SELECT id, active_bugs/);
    expect(sql.tagName).toBe("PRE");
  });
});
