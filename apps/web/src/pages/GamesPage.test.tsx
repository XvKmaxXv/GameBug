import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { jogo, renderComAuth } from "@/catalog/test-utils";
import { GamesPage } from "./GamesPage";

/** IntersectionObserver falso: `rolarAteOFim()` avisa que a sentinela apareceu. */
let observadores: ((e: { isIntersecting: boolean }[]) => void)[] = [];
class FakeIO {
  constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
    observadores.push(cb);
  }
  observe() {}
  disconnect() {}
  unobserve() {}
}
const rolarAteOFim = () =>
  act(async () => {
    observadores.forEach((cb) => cb([{ isIntersecting: true }]));
    await Promise.resolve();
  });

/** API falsa: `total` jogos; `falhar` decide, por página, se responde 503. */
function api(total: number, falhar: (pagina: number, chamada: number) => boolean = () => false) {
  let chamada = 0;
  const fetchMock = vi.fn((url: string) => {
    const u = new URL(url, "http://x");
    const json = (status: number, body: unknown) =>
      Promise.resolve(
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
      );
    if (u.pathname === "/api/genres")
      return json(200, [
        { id: "acao", nome: "Ação" },
        { id: "rpg", nome: "RPG" },
      ]);
    if (u.pathname === "/api/platforms")
      return json(200, [
        { id: "pc", nome: "PC" },
        { id: "celular", nome: "Celular" },
      ]);
    if (u.pathname === "/api/games") {
      chamada++;
      const pagina = Number(u.searchParams.get("pagina") ?? 1);
      const tamanho = Number(u.searchParams.get("tamanho") ?? 12);
      if (falhar(pagina, chamada)) {
        return json(503, {
          type: "about:blank",
          title: "Serviço indisponível",
          status: 503,
          detail: "Tente novamente.",
        });
      }
      const n = u.searchParams.get("busca") === "nada" ? 0 : total;
      const inicio = (pagina - 1) * tamanho;
      const itens = Array.from({ length: Math.max(0, Math.min(tamanho, n - inicio)) }, (_, i) => {
        const id = inicio + i + 1;
        return jogo({ id, slug: `jogo-${id}`, nome: `Jogo ${String(id).padStart(2, "0")}` });
      });
      return json(200, { itens, pagina, tamanho, total: n, total_paginas: Math.ceil(n / tamanho) });
    }
    return json(404, { type: "about:blank", title: "Não encontrado", status: 404, detail: "" });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const chamadasGames = (f: ReturnType<typeof api>) =>
  f.mock.calls.map((c) => c[0]).filter((u) => u.startsWith("/api/games"));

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

beforeEach(() => {
  observadores = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  viewport(1280);
});
afterEach(() => {
  cleanup(); // desmonta antes de tirar o matchMedia e o IntersectionObserver falsos
  vi.unstubAllGlobals();
});

const cards = () => screen.queryAllByTestId(/^jogos-card-/);

describe("GamesPage", () => {
  test("carrega 12 e o contador", async () => {
    api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await waitFor(() => expect(cards()).toHaveLength(12));
    expect(screen.getByTestId("jogos-contador")).toHaveTextContent("30 jogos encontrados");
  });

  test("rolar carrega a 2ª e a 3ª página; página incompleta mostra Fim da lista", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await waitFor(() => expect(cards()).toHaveLength(12));
    expect(screen.queryByTestId("jogos-fim")).toBeNull();
    await rolarAteOFim();
    await waitFor(() => expect(cards()).toHaveLength(24));
    await rolarAteOFim();
    await waitFor(() => expect(cards()).toHaveLength(30));
    expect(screen.getByTestId("jogos-fim")).toHaveTextContent("Fim da lista");
    await rolarAteOFim();
    expect(chamadasGames(f)).toHaveLength(3);
  });

  test("tela alta: a sentinela continua visível depois de carregar, e a lista segue até o fim", async () => {
    // Como o IntersectionObserver de verdade: avisa ao observar e só de novo quando a visibilidade muda.
    // Numa tela alta a sentinela nunca sai da tela, então não há "mudança" depois do primeiro aviso.
    class SempreVisivel {
      constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
      observe() {
        queueMicrotask(() => this.cb([{ isIntersecting: true }]));
      }
      disconnect() {}
      unobserve() {}
    }
    vi.stubGlobal("IntersectionObserver", SempreVisivel);
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await waitFor(() => expect(cards()).toHaveLength(30));
    expect(screen.getByTestId("jogos-fim")).toHaveTextContent("Fim da lista");
    expect(chamadasGames(f)).toHaveLength(3);
  });

  test("busca espera 300 ms e vai para a API", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await waitFor(() => expect(cards()).toHaveLength(12));
    await userEvent.type(screen.getByTestId("jogos-busca"), "farol");
    expect(chamadasGames(f).some((u) => u.includes("busca=farol"))).toBe(false);
    await waitFor(() => expect(chamadasGames(f).some((u) => u.includes("busca=farol"))).toBe(true));
    expect(chamadasGames(f).filter((u) => u.includes("busca=")).length).toBe(1);
  });

  test("filtros e ordem vindos da URL vão para a API", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos?genero=acao&plataforma=pc&preco_max=100&ordem=nota");
    await waitFor(() => expect(chamadasGames(f).length).toBeGreaterThan(0));
    expect(chamadasGames(f)[0]).toContain("genero=acao");
    expect(chamadasGames(f)[0]).toContain("plataforma=pc");
    expect(chamadasGames(f)[0]).toContain("preco_max=100");
    expect(chamadasGames(f)[0]).toContain("ordem=nota");
    expect(await screen.findByTestId("jogos-genero-acao")).toBeChecked();
    expect(screen.getByTestId("jogos-ordem")).toHaveValue("nota");
  });

  test("valores inválidos na URL são ignorados e a lista aparece", async () => {
    const f = api(30);
    renderComAuth(
      <GamesPage />,
      {},
      "/jogos?genero=ACAO&genero=rpg&plataforma=xbox&preco_max=500&busca=" + "a".repeat(81),
    );
    await waitFor(() => expect(cards()).toHaveLength(12));
    for (const u of chamadasGames(f)) {
      expect(u).not.toContain("genero=ACAO");
      expect(u).not.toContain("plataforma=");
      expect(u).not.toContain("preco_max=");
      expect(u).not.toContain("busca=");
    }
    expect(chamadasGames(f).at(-1)).toContain("genero=rpg");
    expect(screen.getByTestId("jogos-plataforma")).toHaveValue("");
    expect(screen.getByRole("slider", { name: "Preço até" })).toHaveAttribute("aria-valuenow", "300");
    expect(screen.queryByTestId("jogos-erro")).toBeNull();
  });

  test("marcar gênero e escolher plataforma refazem a lista", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await userEvent.click(await screen.findByTestId("jogos-genero-rpg"));
    await waitFor(() => expect(chamadasGames(f).at(-1)).toContain("genero=rpg"));
    await userEvent.selectOptions(screen.getByTestId("jogos-plataforma"), "celular");
    await waitFor(() => expect(chamadasGames(f).at(-1)).toContain("plataforma=celular"));
    expect(chamadasGames(f).at(-1)).toContain("pagina=1");
  });

  test("vazio mostra Nenhum jogo encontrado e Limpar filtros zera tudo", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos?busca=nada&genero=acao");
    expect(await screen.findByText("Nenhum jogo encontrado")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Limpar filtros" })[0]!);
    await waitFor(() => expect(cards()).toHaveLength(12));
    const ultima = chamadasGames(f).at(-1)!;
    expect(ultima).not.toContain("busca=");
    expect(ultima).not.toContain("genero=");
  });

  test("filtro Plano: lê ?plano=, envia à API, troca e limpa com os outros filtros", async () => {
    const f = api(30);
    renderComAuth(<GamesPage />, {}, "/jogos?plano=premium&genero=acao");
    const grupo = await screen.findByRole("radiogroup", { name: "Plano" });
    expect(
      within(grupo)
        .getAllByRole("radio")
        .map((r) => r.parentElement?.textContent),
    ).toEqual(["Todos", "Básico", "Premium"]);
    expect(within(grupo).getByRole("radio", { name: "Premium" })).toBeChecked();
    await waitFor(() => expect(chamadasGames(f).at(-1)).toContain("plano=premium"));
    await userEvent.click(within(grupo).getByRole("radio", { name: "Básico" }));
    await waitFor(() => expect(chamadasGames(f).at(-1)).toContain("plano=basico"));
    await userEvent.click(screen.getByTestId("jogos-limpar"));
    await waitFor(() => expect(chamadasGames(f).at(-1)).not.toContain("plano="));
    expect(chamadasGames(f).at(-1)).not.toContain("genero=");
    expect(within(grupo).getByRole("radio", { name: "Todos" })).toBeChecked();
  });

  test("503 na 2ª página: mantém os 12, Tentar novamente busca de novo a 2ª e não duplica", async () => {
    const f = api(30, (pagina, chamada) => pagina === 2 && chamada === 2);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await waitFor(() => expect(cards()).toHaveLength(12));
    await rolarAteOFim();
    expect(await screen.findByTestId("jogos-erro")).toHaveTextContent("Não foi possível carregar os jogos.");
    expect(cards()).toHaveLength(12);
    await userEvent.click(screen.getByTestId("jogos-tentar-novamente"));
    await waitFor(() => expect(cards()).toHaveLength(24));
    expect(new Set(cards().map((c) => c.dataset.testid)).size).toBe(24);
    expect(chamadasGames(f).at(-1)).toContain("pagina=2");
    expect(screen.queryByTestId("jogos-erro")).toBeNull();
  });

  test("503 na 1ª página mostra o erro e Tentar novamente carrega", async () => {
    api(30, (_p, chamada) => chamada === 1);
    renderComAuth(<GamesPage />, {}, "/jogos");
    await userEvent.click(await screen.findByTestId("jogos-tentar-novamente"));
    await waitFor(() => expect(cards()).toHaveLength(12));
  });

  test("controle deslizante mostra o rótulo do preço", async () => {
    api(30);
    renderComAuth(<GamesPage />, {}, "/jogos?preco_max=120");
    expect(await screen.findByText("Preço até R$ 120")).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Preço até" })).toHaveAttribute("aria-valuenow", "120");
    expect(screen.getByRole("slider", { name: "Preço até" })).toHaveAttribute("aria-valuetext", "R$ 120");
  });

  test("celular: botão Filtros abre o painel com os filtros", async () => {
    viewport(390);
    api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByTestId("jogos-filtros-abrir"));
    const painel = screen.getByRole("dialog", { name: "Filtros" });
    expect(within(painel).getByText("Gênero")).toBeInTheDocument();
    await userEvent.click(within(painel).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("celular: o painel prende o foco (Tab e Shift+Tab) e, ao fechar com Esc, o foco volta ao Filtros", async () => {
    viewport(390);
    api(30);
    renderComAuth(<GamesPage />, {}, "/jogos");
    const abrirBotao = screen.getByTestId("jogos-filtros-abrir");
    await userEvent.click(abrirBotao);
    const painel = screen.getByRole("dialog", { name: "Filtros" });
    const fechar = within(painel).getByRole("button", { name: "Fechar" });
    const limparBotao = within(painel).getByRole("button", { name: "Limpar filtros" });
    expect(fechar).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(limparBotao).toHaveFocus();
    await userEvent.tab();
    expect(fechar).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(abrirBotao).toHaveFocus();
  });
});
