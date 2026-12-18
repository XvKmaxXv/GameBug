import type { WishlistItem } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { cart } from "@/commerce/test-cart";
import { HANDLE_PLAIN, ROW_NEXT } from "@/presentation/ids";
import { mockApi, problem, sentBody } from "@/test/api";
import { WishlistPage } from "./WishlistPage";

const item = (n: number, id: number, slug: string, nome: string, over: Partial<WishlistItem> = {}) => ({
  jogo_id: id,
  slug,
  nome,
  posicao: n,
  preco: 100,
  preco_original: null,
  em_promocao: false,
  adicionado_em: "2026-01-10T15:00:00.000Z",
  ...over,
});

const lista = (): WishlistItem[] => [
  item(1, 11, "pista-neon", "Pista Neon", { preco: 39.9, preco_original: 59.9, em_promocao: true }),
  item(2, 2, "estrela-de-ferro", "Estrela de Ferro"),
  item(3, 7, "farol-de-cobre", "Farol de Cobre"),
];

const nomes = () =>
  within(screen.getByTestId("lista-desejos"))
    .getAllByRole("listitem")
    .map((li) => within(li).getByRole("heading", { level: 2 }).textContent);

/** O jsdom não mede nada: dá a cada item da lista uma caixa de 100 px de altura, empilhada. */
function medirItens() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const li = this.closest("li");
    const i = li?.parentElement ? Array.from(li.parentElement.children).indexOf(li) : 0;
    const top = li ? i * 100 : 0;
    return {
      top,
      bottom: top + (li ? 100 : 0),
      left: 0,
      right: li ? 300 : 0,
      width: li ? 300 : 0,
      height: li ? 100 : 0,
      x: 0,
      y: top,
      toJSON: () => ({}),
    };
  });
}

type Rotas = Parameters<typeof mockApi>[0];
function abrir(extra: Rotas = {}, itens: WishlistItem[] = lista()) {
  const f = mockApi({
    "GET /wishlist": { status: 200, body: itens },
    "GET /cart": { status: 200, body: cart([]) },
    ...extra,
  });
  renderComAuth(<WishlistPage />, logado, "/lista-de-desejos");
  return f;
}
const chamadas = (f: ReturnType<typeof mockApi>, metodo: string) =>
  f.mock.calls.filter(([, init]) => (init?.method ?? "GET") === metodo);

async function moverComTeclado(user: ReturnType<typeof userEvent.setup>, nome: string) {
  const alca = await screen.findByRole("button", { name: `Arrastar ${nome}` });
  alca.focus();
  await user.keyboard(" ");
  await user.keyboard("{ArrowDown}");
  await user.keyboard(" ");
}

beforeEach(() => {
  localStorage.clear();
  medirItens();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("WishlistPage", () => {
  test("itens na ordem da API, com posição, preço, original riscado e selo", async () => {
    abrir();
    expect(await screen.findByTestId("lista-desejos")).toBeInTheDocument();
    expect(nomes()).toEqual(["Pista Neon", "Estrela de Ferro", "Farol de Cobre"]);
    expect(screen.getByTestId("desejo-pista-neon-posicao")).toHaveTextContent("1");
    expect(screen.getByTestId("desejo-farol-de-cobre-posicao")).toHaveTextContent("3");
    const preco = screen.getByTestId("desejo-pista-neon-preco");
    expect(preco).toHaveTextContent("R$ 39,90");
    expect(preco.querySelector("s")).toHaveTextContent("R$ 59,90");
    expect(screen.getByTestId("desejo-pista-neon-promocao")).toHaveTextContent("Em promoção");
    expect(screen.queryByTestId("desejo-estrela-de-ferro-promocao")).toBeNull();
    expect(screen.getByTestId("desejo-estrela-de-ferro")).toHaveTextContent("Adicionado em 10/01/2026");
  });

  test("vazia: mensagem e link para os jogos", async () => {
    abrir({}, []);
    expect(await screen.findByTestId("lista-desejos-vazia")).toHaveTextContent(
      "Sua lista de desejos está vazia.",
    );
    expect(screen.getByRole("link", { name: "Ver jogos" })).toHaveAttribute("href", "/jogos");
    expect(screen.queryByTestId("lista-desejos")).toBeNull();
  });

  test("alça é um botão focável com o nome do jogo", async () => {
    abrir();
    const alca = await screen.findByRole("button", { name: "Arrastar Pista Neon" });
    expect(alca).toHaveAttribute("tabindex", "0");
    expect(screen.getByTestId("desejo-pista-neon-alca")).toBe(alca);
  });

  test("teclado: Espaço, seta para baixo e Espaço enviam a nova ordem e já mostram a tela nova", async () => {
    const f = abrir({
      "PUT /wishlist/order": { status: 200, body: [] },
    });
    const user = userEvent.setup();
    await moverComTeclado(user, "Pista Neon");
    await waitFor(() => expect(chamadas(f, "PUT")).toHaveLength(1));
    const n = f.mock.calls.findIndex(([, init]) => init?.method === "PUT");
    expect(f.mock.calls[n]![0]).toBe("/api/wishlist/order");
    expect(sentBody(f, n)).toEqual({ jogo_ids: [2, 11, 7] });
    expect(nomes()).toEqual(["Estrela de Ferro", "Pista Neon", "Farol de Cobre"]);
    expect(screen.getByTestId("desejo-pista-neon-posicao")).toHaveTextContent("2");
  });

  test("dois arrastes rápidos: o segundo PUT só sai depois que o primeiro responde", async () => {
    const respostas: (() => void)[] = [];
    const f = abrir({ "PUT /wishlist/order": { status: 200, body: [] } });
    const base = f.getMockImplementation()!;
    f.mockImplementation(async (u: string, init: RequestInit = {}) => {
      if (init.method === "PUT") await new Promise<void>((r) => respostas.push(r));
      return base(u, init);
    });
    const user = userEvent.setup();
    await moverComTeclado(user, "Pista Neon");
    await waitFor(() => expect(chamadas(f, "PUT")).toHaveLength(1));
    await moverComTeclado(user, "Pista Neon");
    expect(nomes()).toEqual(["Estrela de Ferro", "Farol de Cobre", "Pista Neon"]);
    expect(chamadas(f, "PUT")).toHaveLength(1);
    respostas[0]!();
    await waitFor(() => expect(chamadas(f, "PUT")).toHaveLength(2));
    const ultimo = f.mock.calls.findLastIndex(([, init]) => init?.method === "PUT");
    expect(sentBody(f, ultimo)).toEqual({ jogo_ids: [2, 7, 11] });
    respostas[1]!();
  });

  test("anuncia em pt-BR para leitores de tela", async () => {
    abrir({ "PUT /wishlist/order": { status: 200, body: [] } });
    const user = userEvent.setup();
    const alca = await screen.findByRole("button", { name: "Arrastar Pista Neon" });
    alca.focus();
    await user.keyboard(" ");
    await waitFor(() => expect(document.body).toHaveTextContent("Pegou Pista Neon. Posição 1 de 3."));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(document.body).toHaveTextContent("Pista Neon foi para a posição 2 de 3."));
    await user.keyboard(" ");
    await waitFor(() => expect(document.body).toHaveTextContent("Pista Neon solto na posição 2 de 3."));
  });

  test("PUT com erro: volta à ordem anterior e mostra a mensagem", async () => {
    const f = abrir({ "PUT /wishlist/order": problem(500, "Falha ao salvar a ordem.") });
    const user = userEvent.setup();
    await moverComTeclado(user, "Pista Neon");
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha ao salvar a ordem.");
    expect(chamadas(f, "PUT")).toHaveLength(1);
    expect(nomes()).toEqual(["Pista Neon", "Estrela de Ferro", "Farol de Cobre"]);
    expect(screen.getByTestId("desejo-pista-neon-posicao")).toHaveTextContent("1");
  });

  test("PUT com erro: relê a lista do servidor em vez de restaurar o retrato (item removido não volta)", async () => {
    let servidor = lista();
    abrir(
      {
        "GET /wishlist": () => ({ status: 200, body: servidor }),
        "PUT /wishlist/order": () => {
          // Enquanto o PUT estava em voo, outro pedido tirou o Farol de Cobre da lista.
          servidor = servidor.filter((i) => i.jogo_id !== 7);
          return problem(422, "A lista enviada não corresponde à sua lista de desejos.");
        },
      },
      lista(),
    );
    const user = userEvent.setup();
    await moverComTeclado(user, "Pista Neon");
    expect(await screen.findByRole("alert")).toHaveTextContent("A lista enviada não corresponde");
    await waitFor(() => expect(nomes()).toEqual(["Pista Neon", "Estrela de Ferro"]));
  });

  test("Esc no meio do movimento: nenhum PUT e a ordem fica", async () => {
    const f = abrir({ "PUT /wishlist/order": { status: 200, body: [] } });
    const user = userEvent.setup();
    const alca = await screen.findByRole("button", { name: "Arrastar Pista Neon" });
    alca.focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(document.body).toHaveTextContent("Movimento cancelado. Pista Neon voltou à posição 1."),
    );
    expect(chamadas(f, "PUT")).toHaveLength(0);
    expect(nomes()).toEqual(["Pista Neon", "Estrela de Ferro", "Farol de Cobre"]);
  });

  test("HANDLE_PLAIN: alça fora da ordem de foco e o teclado não move", async () => {
    ligarVariacoes(HANDLE_PLAIN);
    const f = abrir({ "PUT /wishlist/order": { status: 200, body: [] } });
    const user = userEvent.setup();
    const alca = await screen.findByRole("button", { name: "Arrastar Pista Neon" });
    await waitFor(() => expect(alca).toHaveAttribute("tabindex", "-1"));
    await moverComTeclado(user, "Pista Neon");
    expect(chamadas(f, "PUT")).toHaveLength(0);
    expect(nomes()).toEqual(["Pista Neon", "Estrela de Ferro", "Farol de Cobre"]);
  });

  test("Remover no 1º envia o DELETE dele e tira da tela", async () => {
    const f = abrir({ "DELETE /wishlist/11": { status: 204 } });
    const user = userEvent.setup();
    await user.click(
      within(await screen.findByTestId("desejo-pista-neon")).getByRole("button", { name: "Remover" }),
    );
    await waitFor(() => expect(chamadas(f, "DELETE").map(([u]) => u)).toEqual(["/api/wishlist/11"]));
    await waitFor(() => expect(nomes()).toEqual(["Estrela de Ferro", "Farol de Cobre"]));
    expect(screen.getByTestId("desejo-estrela-de-ferro-posicao")).toHaveTextContent("1");
  });

  test("ROW_NEXT: Remover do 1º apaga o 2º; no último apaga o 1º", async () => {
    ligarVariacoes(ROW_NEXT);
    const f = abrir({ "DELETE /wishlist/2": { status: 204 }, "DELETE /wishlist/11": { status: 204 } });
    const user = userEvent.setup();
    await screen.findByTestId("lista-desejos");
    await new Promise((r) => setTimeout(r, 50));
    await user.click(
      within(screen.getByTestId("desejo-pista-neon")).getByRole("button", { name: "Remover" }),
    );
    await waitFor(() => expect(chamadas(f, "DELETE").map(([u]) => u)).toEqual(["/api/wishlist/2"]));
    // Sobraram Pista Neon e Farol de Cobre: o último aponta para o primeiro.
    await waitFor(() => expect(nomes()).toEqual(["Pista Neon", "Farol de Cobre"]));
    await user.click(
      within(screen.getByTestId("desejo-farol-de-cobre")).getByRole("button", { name: "Remover" }),
    );
    await waitFor(() =>
      expect(chamadas(f, "DELETE").map(([u]) => u)).toEqual(["/api/wishlist/2", "/api/wishlist/11"]),
    );
  });

  test("Adicionar ao carrinho envia o jogo e vira No carrinho desativado", async () => {
    const f = abrir({
      "POST /cart/items": { status: 201, body: cart([{ id: 11, slug: "pista-neon", preco: 39.9 }]) },
    });
    const user = userEvent.setup();
    const li = await screen.findByTestId("desejo-pista-neon");
    await user.click(within(li).getByRole("button", { name: "Adicionar ao carrinho" }));
    const n = f.mock.calls.findIndex(([u, init]) => u === "/api/cart/items" && init?.method === "POST");
    expect(sentBody(f, n)).toEqual({ jogo_id: 11 });
    const noCarrinho = await within(li).findByRole("button", { name: "No carrinho" });
    expect(noCarrinho).toBeDisabled();
  });

  test("409 ao adicionar ao carrinho aparece em alerta", async () => {
    abrir({ "POST /cart/items": problem(409, "Você já tem este jogo.") });
    const user = userEvent.setup();
    const li = await screen.findByTestId("desejo-pista-neon");
    await user.click(within(li).getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Você já tem este jogo.");
  });
});
