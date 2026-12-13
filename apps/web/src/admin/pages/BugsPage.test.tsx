import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

/** Catálogo fictício com a distribuição real por área (76 bugs, 12 de checkout). */
const AREAS: [string, number][] = [
  ["autenticacao", 6],
  ["catalogo", 10],
  ["checkout", 12],
  ["incidentes", 7],
  ["notificacoes", 5],
  ["profile", 12],
  ["rental", 12],
  ["subscription", 12],
];

function catalogo() {
  return AREAS.flatMap(([area, n]) =>
    Array.from({ length: n }, (_, i) => ({
      codigo: `T_${area.toUpperCase()}_${i + 1}`,
      area,
      tipo: i % 2 === 0 ? "funcional" : "visual",
      severidade: i % 3 === 0 ? "alta" : "media",
      descricao: `descrição ${area} ${i + 1}`,
      sintoma: `sintoma ${area} ${i + 1}`,
      frontend: area === "catalogo" && i < 3,
      escopo: area === "autenticacao" && i < 2 ? "conta" : "sessao",
      pacotes: i === 0 ? ["pacote_x"] : [],
    })),
  ).map((b) =>
    b.codigo === "T_CHECKOUT_2"
      ? { ...b, descricao: "Aplica o CUPOM duas vezes" }
      : b.codigo === "T_RENTAL_3"
        ? { ...b, sintoma: "Promoção some do aluguel" }
        : b,
  );
}

const bugs = (valem = true) => ({
  status: 200,
  body: {
    total: 76,
    sorteaveis: 74,
    itens: catalogo(),
    seeds_conhecidas: {
      valem,
      chaos_bug_count: valem ? 5 : 7,
      itens: [{ codigo: "T_CATALOGO_1", seed: "cat-0005" }],
    },
  },
});

afterEach(() => vi.unstubAllGlobals());

async function abrir(valem = true) {
  mockApi({ ...ADMIN_ME, "GET /admin/bugs": bugs(valem) });
  renderAdmin("/admin/bugs");
  await screen.findAllByTestId("admin-bug-linha");
}

const contador = () => screen.getByTestId("admin-bugs-contador");

describe("admin: catálogo de bugs", () => {
  test("mostra todos com o contador e a coluna Pacotes", async () => {
    await abrir();
    expect(contador()).toHaveTextContent("76 de 76 (74 sorteáveis)");
    expect(screen.getAllByTestId("admin-bug-linha")).toHaveLength(76);
    const tabela = screen.getByTestId("admin-bugs-tabela");
    expect(within(tabela).getByRole("columnheader", { name: "Pacotes" })).toBeInTheDocument();
    expect(within(tabela).getAllByText("pacote_x").length).toBeGreaterThan(0);
  });

  test("filtrar por área checkout", async () => {
    await abrir();
    await userEvent.selectOptions(screen.getByTestId("admin-bugs-filtro-area"), "checkout");
    expect(contador()).toHaveTextContent("12 de 76");
    expect(screen.getAllByTestId("admin-bug-linha")).toHaveLength(12);
  });

  test("o texto acha pela descrição, sem diferenciar maiúsculas nem acentos", async () => {
    await abrir();
    await userEvent.type(screen.getByTestId("admin-bugs-filtro-texto"), "cupom");
    expect(contador()).toHaveTextContent("1 de 76");
    expect(screen.getByTestId("admin-bug-linha")).toHaveTextContent("T_CHECKOUT_2");

    await userEvent.clear(screen.getByTestId("admin-bugs-filtro-texto"));
    await userEvent.type(screen.getByTestId("admin-bugs-filtro-texto"), "promocao");
    expect(screen.getByTestId("admin-bug-linha")).toHaveTextContent("T_RENTAL_3");

    await userEvent.clear(screen.getByTestId("admin-bugs-filtro-texto"));
    await userEvent.type(screen.getByTestId("admin-bugs-filtro-texto"), "t_profile_1");
    expect(contador()).toHaveTextContent("4 de 76");
  });

  test("frontend Sim só mostra os de frontend", async () => {
    await abrir();
    await userEvent.selectOptions(screen.getByTestId("admin-bugs-filtro-frontend"), "Sim");
    const linhas = screen.getAllByTestId("admin-bug-linha");
    expect(linhas).toHaveLength(3);
    for (const l of linhas) expect(l).toHaveTextContent("T_CATALOGO_");
  });

  test("tipo e severidade com as opções tiradas dos dados", async () => {
    await abrir();
    const tipo = screen.getByTestId("admin-bugs-filtro-tipo");
    expect([...within(tipo).getAllByRole("option")].map((o) => o.textContent)).toEqual([
      "Todos",
      "funcional",
      "visual",
    ]);
    await userEvent.selectOptions(tipo, "visual");
    await userEvent.selectOptions(screen.getByTestId("admin-bugs-filtro-severidade"), "alta");
    for (const l of screen.getAllByTestId("admin-bug-linha")) {
      expect(l).toHaveTextContent("visual");
      expect(l).toHaveTextContent("alta");
    }
  });

  test("seeds conhecidas sem aviso quando valem", async () => {
    await abrir();
    const seeds = screen.getByTestId("admin-seeds-conhecidas");
    expect(seeds).toHaveTextContent("T_CATALOGO_1");
    expect(seeds).toHaveTextContent("cat-0005");
    expect(seeds).not.toHaveTextContent("Estas seeds valem só");
  });

  test("o aviso das seeds com valem false", async () => {
    await abrir(false);
    expect(screen.getByTestId("admin-seeds-conhecidas")).toHaveTextContent(
      "Estas seeds valem só para CHAOS_BUG_COUNT=5 (atual: 7).",
    );
  });
});
