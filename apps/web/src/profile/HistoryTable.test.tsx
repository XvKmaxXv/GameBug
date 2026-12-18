import type { HistoryItem, HistoryPage } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth, variacoesProntas } from "@/catalog/test-utils";
import { TABLE_WIDE } from "@/presentation/ids";
import { mockApi } from "@/test/api";
import { HistoryTable } from "./HistoryTable";

function viewport(width: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((q: string) => {
      const max = /max-width:\s*(\d+)px/.exec(q);
      return {
        matches: max ? width <= Number(max[1]) : false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
    }),
  );
}

const itens: HistoryItem[] = [
  {
    data: "2026-01-10T15:00:00.000Z",
    tipo: "pedido",
    numero: "GB-0003",
    descricao: "2 itens",
    valor: 31.8,
    status: "pago",
  },
  {
    data: "2026-01-09T15:00:00.000Z",
    tipo: "lista_desejos",
    numero: null,
    descricao: "Estrela de Ferro",
    valor: null,
    status: null,
  },
];
const pagina = (over: Partial<HistoryPage> = {}): HistoryPage => ({
  itens,
  pagina: 1,
  por_pagina: 10,
  total: 12,
  total_paginas: 2,
  ...over,
});

const URL1 = "GET /profile/history?pagina=1&ordem=data&direcao=desc";

function abrir(routes: Record<string, { status: number; body?: unknown }>) {
  const f = mockApi(routes);
  renderComAuth(<HistoryTable />, logado, "/perfil");
  return f;
}
const urls = (f: ReturnType<typeof mockApi>) => f.mock.calls.map(([u]) => u);

beforeEach(() => {
  localStorage.clear();
  viewport(1280);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HistoryTable", () => {
  test("tabela com linhas, rótulos e paginação", async () => {
    const f = abrir({ [URL1]: { status: 200, body: pagina() } });
    expect(await screen.findByText("GB-0003")).toBeInTheDocument();
    expect(urls(f)[0]).toBe("/api/profile/history?pagina=1&ordem=data&direcao=desc");
    expect(screen.getByRole("table", { name: "Histórico da conta" })).toBeInTheDocument();
    expect(screen.getByText("R$ 31,80")).toBeInTheDocument();
    expect(screen.getByText("Pago")).toBeInTheDocument();
    expect(screen.getByText("Pedido")).toBeInTheDocument();
    expect(screen.getByText("10/01/2026")).toBeInTheDocument();
    expect(screen.getByText("Página 1 de 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("lista de desejos mostra — em número, valor e status", async () => {
    abrir({ [URL1]: { status: 200, body: pagina() } });
    const linha = (await screen.findByText("Estrela de Ferro")).closest("tr")!;
    expect(within(linha).getByText("Lista de desejos")).toBeInTheDocument();
    expect(within(linha).getAllByText("—")).toHaveLength(3);
  });

  test("Próxima pede a página 2", async () => {
    const f = abrir({
      [URL1]: { status: 200, body: pagina() },
      "GET /profile/history?pagina=2&ordem=data&direcao=desc": {
        status: 200,
        body: pagina({ pagina: 2, itens: [] }),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Próxima" }));
    await waitFor(() => expect(urls(f)).toContain("/api/profile/history?pagina=2&ordem=data&direcao=desc"));
  });

  test("clicar em Valor ordena desc, depois asc, com aria-sort", async () => {
    const f = abrir({
      [URL1]: { status: 200, body: pagina() },
      "GET /profile/history?pagina=1&ordem=valor&direcao=desc": { status: 200, body: pagina() },
      "GET /profile/history?pagina=1&ordem=valor&direcao=asc": { status: 200, body: pagina() },
    });
    await screen.findByText("GB-0003");
    expect(screen.getByRole("columnheader", { name: "Data" })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("columnheader", { name: "Valor" })).toHaveAttribute("aria-sort", "none");
    await userEvent.click(screen.getByRole("button", { name: "Valor" }));
    await waitFor(() => expect(urls(f)).toContain("/api/profile/history?pagina=1&ordem=valor&direcao=desc"));
    expect(screen.getByRole("columnheader", { name: "Valor" })).toHaveAttribute("aria-sort", "descending");
    await userEvent.click(screen.getByRole("button", { name: "Valor" }));
    await waitFor(() => expect(urls(f)).toContain("/api/profile/history?pagina=1&ordem=valor&direcao=asc"));
    expect(screen.getByRole("columnheader", { name: "Valor" })).toHaveAttribute("aria-sort", "ascending");
  });

  test("página além da última (o histórico encolheu): volta para a última página com dados", async () => {
    const f = abrir({
      [URL1]: { status: 200, body: pagina() },
      "GET /profile/history?pagina=2&ordem=data&direcao=desc": {
        status: 200,
        body: pagina({ itens: [], pagina: 2, total: 2, total_paginas: 1 }),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Próxima" }));
    await waitFor(() => expect(urls(f).filter((u) => u.includes("pagina=1"))).toHaveLength(2));
    expect(await screen.findByText("GB-0003")).toBeInTheDocument();
    expect(screen.queryByText("Nada por aqui ainda.")).toBeNull();
  });

  test("vazio", async () => {
    abrir({ [URL1]: { status: 200, body: pagina({ itens: [], total: 0, total_paginas: 0 }) } });
    expect(await screen.findByText("Nada por aqui ainda.")).toBeInTheDocument();
    expect(screen.queryByText(/Página 1/)).toBeNull();
  });

  test("390 px: cartões e combobox Ordenar por", async () => {
    viewport(390);
    const f = abrir({
      [URL1]: { status: 200, body: pagina() },
      "GET /profile/history?pagina=1&ordem=valor&direcao=asc": { status: 200, body: pagina() },
    });
    expect(await screen.findByText("GB-0003")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Ordenar por" }), "Valor (menor)");
    await waitFor(() => expect(urls(f)).toContain("/api/profile/history?pagina=1&ordem=valor&direcao=asc"));
  });

  test("390 px com TABLE_WIDE: continua tabela larga (720 px), sem rolagem própria e sem combobox", async () => {
    viewport(390);
    ligarVariacoes(TABLE_WIDE);
    abrir({ [URL1]: { status: 200, body: pagina() } });
    await screen.findByText("GB-0003");
    await waitFor(() => expect(screen.getByRole("table")).toHaveClass("min-w-[720px]"));
    // Sem o contêiner com rolagem: a tabela estoura a página.
    expect(screen.getByRole("table").parentElement).not.toHaveClass("overflow-x-auto");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  test("desktop com TABLE_WIDE: a tabela fica normal, dentro do contêiner com rolagem", async () => {
    viewport(1280);
    ligarVariacoes(TABLE_WIDE);
    abrir({ [URL1]: { status: 200, body: pagina() } });
    await screen.findByText("GB-0003");
    await variacoesProntas();
    expect(screen.getByRole("table")).not.toHaveClass("min-w-[720px]");
    expect(screen.getByRole("table").parentElement).toHaveClass("overflow-x-auto");
  });
});
