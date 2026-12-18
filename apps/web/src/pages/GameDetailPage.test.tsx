import type { GameDetail, Review } from "@gamebug/shared";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Route, Routes, useLocation, useParams } from "react-router-dom";
import { cart } from "@/commerce/test-cart";
import { jogo, logado, ME_QA, renderComAuth } from "@/catalog/test-utils";
import { GameDetailPage } from "./GameDetailPage";

function detalhe(over: Partial<GameDetail> = {}): GameDetail {
  return {
    ...jogo({ id: 7, slug: "farol-de-cobre", nome: "Farol de Cobre", preco: 89.9, nota: 4.2 }),
    descricao: "Um farol, um mistério e uma tempestade que não passa.",
    lancamento: "2024-03-15T00:00:00.000Z",
    aluguel: { dias_3: 13.9, dias_7: 22.9, dias_14: 35.9 },
    planos: ["basico", "premium"],
    promocao_termina_em: null,
    destaque: false,
    na_biblioteca: false,
    na_lista_desejos: false,
    incluso_na_assinatura: false,
    aluguel_atual: null,
    ...over,
  };
}

function avaliacao(n: number, over: Partial<Review> = {}): Review {
  return {
    id: `fixa-${n}`,
    autor: `Autor ${n}`,
    nota: 4,
    comentario: `Comentário ${n}`,
    data: "2026-01-01T12:00:00.000Z",
    da_sessao: false,
    ...over,
  };
}

const json = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );

interface Opcoes {
  jogo?: GameDetail | null;
  /** Total de avaliações fixas (5 por página). */
  avaliacoes?: number;
  /** Resposta do POST: 201 (padrão), 409 ou 422. */
  post?: 201 | 409 | 422;
  /** Segura a resposta das avaliações até `soltar()`. */
  segurarAvaliacoes?: boolean;
  agora?: string;
  /** Jogo 7 já no carrinho. */
  noCarrinho?: boolean;
  /** Jogo 7 no carrinho como aluguel. */
  comoAluguel?: boolean;
  /** `POST /library/7/play` responde 200. */
  jogar?: boolean;
  /** Segura a resposta do carrinho até `soltarCarrinho()`. */
  segurarCarrinho?: boolean;
  /** A avaliação nova vai para o fim da lista (ex.: fixas com data mais recente que o relógio da sessão). */
  novaNoFim?: boolean;
}

const carrinho = (ids: number[]) => cart(ids.map((id) => ({ id, slug: "farol-de-cobre", preco: 89.9 })));

function api(o: Opcoes = {}) {
  const lista: Review[] = Array.from({ length: o.avaliacoes ?? 7 }, (_, i) => avaliacao(i + 1));
  let soltar = () => {};
  const segura = o.segurarAvaliacoes ? new Promise<void>((r) => (soltar = r)) : Promise.resolve();
  let soltarCarrinho = () => {};
  const seguraCarrinho = o.segurarCarrinho
    ? new Promise<void>((r) => (soltarCarrinho = r))
    : Promise.resolve();
  let itensCarrinho = o.noCarrinho ? [7] : [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://x");
    if (u.pathname === "/api/cart") {
      await seguraCarrinho;
      const c = carrinho(itensCarrinho);
      if (o.comoAluguel)
        c.itens = [
          { ...cart([{ id: 7, slug: "farol-de-cobre", preco: 22.9 }]).itens[0]!, tipo: "aluguel", dias: 7 },
        ];
      return json(200, c);
    }
    if (u.pathname === "/api/cart/items" && init?.method === "POST") {
      itensCarrinho = [7];
      return json(201, carrinho(itensCarrinho));
    }
    if (u.pathname === "/api/library/7/play" && o.jogar)
      return json(200, { jogo: "Farol de Cobre", iniciado_em: "2026-12-06T12:00:00.000Z" });
    if (u.pathname === "/api/auth/me")
      return json(200, { ...ME_QA, sessao: { ...ME_QA.sessao, agora: o.agora ?? ME_QA.sessao.agora } });
    if (u.pathname === "/api/games/farol-de-cobre/reviews" && init?.method === "POST") {
      const status = o.post ?? 201;
      if (status === 409)
        return json(409, {
          type: "about:blank",
          title: "Conflito",
          status,
          detail: "Você já avaliou este jogo.",
        });
      if (status === 422)
        return json(422, {
          type: "about:blank",
          title: "Dados inválidos",
          status,
          detail: "O comentário não pode ficar vazio.",
        });
      const body = JSON.parse(init.body as string) as { nota: number; comentario: string };
      const nova = avaliacao(0, {
        id: "nova",
        autor: "qa_user",
        ...body,
        data: "2026-01-10T12:00:00.000Z",
        da_sessao: true,
      });
      if (o.novaNoFim) lista.push(nova);
      else lista.unshift(nova);
      return json(201, nova);
    }
    if (u.pathname === "/api/games/farol-de-cobre/reviews") {
      await segura;
      const pagina = Number(u.searchParams.get("pagina") ?? 1);
      const itens = lista.slice((pagina - 1) * 5, pagina * 5);
      return json(200, {
        itens,
        pagina,
        tamanho: 5,
        total: lista.length,
        total_paginas: Math.ceil(lista.length / 5),
      });
    }
    if (u.pathname === "/api/games/farol-de-cobre" || u.pathname === "/api/games/7") {
      return o.jogo === null
        ? json(404, {
            type: "about:blank",
            title: "Não encontrado",
            status: 404,
            detail: "Jogo não encontrado.",
          })
        : json(200, o.jogo ?? detalhe());
    }
    return json(404, { type: "about:blank", title: "Não encontrado", status: 404, detail: "" });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, soltar: () => soltar(), soltarCarrinho: () => soltarCarrinho() };
}

function LocalizacaoAtual() {
  const l = useLocation();
  return <p data-testid="local">{`${l.pathname}${l.search}`}</p>;
}

function JogarFalso() {
  return <p>Tela do jogo {useParams().slug}</p>;
}

function abrir(auth = {}, caminho = "/jogos/farol-de-cobre") {
  return renderComAuth(
    <Routes>
      <Route path="/jogos/:slug" element={<GameDetailPage />} />
      <Route path="/jogar/:slug" element={<JogarFalso />} />
    </Routes>,
    auth,
    caminho,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GameDetailPage", () => {
  test("mostra dados, aluguel, planos e botões", async () => {
    api();
    abrir();
    expect(await screen.findByRole("heading", { level: 1, name: "Farol de Cobre" })).toBeInTheDocument();
    expect(screen.getByText("Um farol, um mistério e uma tempestade que não passa.")).toBeInTheDocument();
    // Rótulos só em elementos com papel: a classificação e a nota são imagens com nome.
    expect(screen.getByRole("img", { name: "Classificação indicativa: 14 anos" })).toHaveTextContent("14");
    expect(screen.getByRole("img", { name: "Nota 4,2 de 5" })).toBeInTheDocument();
    expect(screen.getByText("Ação")).toBeInTheDocument();
    expect(screen.getByText("PC")).toBeInTheDocument();
    expect(screen.getByText("15/03/2024")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s89,90/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s13,90/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s22,90/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s35,90/)).toBeInTheDocument();
    expect(screen.getByText("Incluso nos planos Básico e Premium")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Alugar" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Comprar" })).toBeEnabled();
  });

  test('"Incluso no plano" leva a /assinatura', async () => {
    api();
    abrir();
    expect(await screen.findByRole("link", { name: "Incluso nos planos Básico e Premium" })).toHaveAttribute(
      "href",
      "/assinatura",
    );
  });

  test("incluso na assinatura: selo, Jogar, Alugar desativado com dica e Comprar ativo", async () => {
    const { fetchMock } = api({ jogo: detalhe({ incluso_na_assinatura: true }), jogar: true });
    abrir(logado);
    const selo = await screen.findByText("Incluso na sua assinatura");
    // O selo fica ao lado do Comprar, na mesma linha dos botões.
    expect(selo.parentElement).toContainElement(screen.getByRole("button", { name: "Comprar" }));
    const alugar = screen.getByRole("button", { name: "Alugar" });
    expect(alugar).toHaveAttribute("aria-disabled", "true");
    expect(alugar).toHaveAccessibleDescription("Este jogo está incluso na sua assinatura.");
    await userEvent.click(alugar);
    expect(screen.queryByRole("region", { name: /Alugar Farol/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Comprar" })).not.toHaveAttribute("aria-disabled");
    await userEvent.click(screen.getByRole("button", { name: "Jogar" }));
    expect(await screen.findByText("Tela do jogo farol-de-cobre")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/play"))).toBe(false);
  });

  test("sem incluso_na_assinatura não há selo nem Jogar", async () => {
    api();
    abrir(logado);
    await screen.findByRole("button", { name: "Comprar" });
    expect(screen.queryByText("Incluso na sua assinatura")).toBeNull();
    expect(screen.queryByRole("button", { name: "Jogar" })).toBeNull();
  });

  test("Comprar adiciona e vira No carrinho", async () => {
    const { fetchMock } = api();
    abrir(logado);
    await userEvent.click(await screen.findByRole("button", { name: "Comprar" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado ao carrinho");
    expect(screen.getByRole("link", { name: "Ver carrinho" })).toHaveAttribute("href", "/carrinho");
    const noCarrinho = await screen.findByRole("button", { name: "No carrinho" });
    expect(noCarrinho).toHaveAttribute("aria-disabled", "true");
    expect(noCarrinho).toHaveFocus();
    const post = fetchMock.mock.calls.find(([u]) => u === "/api/cart/items");
    expect(JSON.parse((post?.[1] as RequestInit).body as string)).toEqual({ jogo_id: 7 });
  });

  test("Comprar fica inativo até o carrinho carregar; o jogo que já está nele não é adicionado de novo", async () => {
    const { fetchMock, soltarCarrinho } = api({ noCarrinho: true, segurarCarrinho: true });
    abrir(logado);
    const comprar = await screen.findByRole("button", { name: "Comprar" });
    expect(comprar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(comprar);
    expect(fetchMock.mock.calls.some(([u]) => u === "/api/cart/items")).toBe(false);
    await act(async () => {
      soltarCarrinho();
      await Promise.resolve();
    });
    expect(await screen.findByRole("button", { name: "No carrinho" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("sessão ainda carregando: Comprar e Alugar ficam inativos e não levam ao login", async () => {
    api();
    renderComAuth(
      <Routes>
        <Route path="/jogos/:slug" element={<GameDetailPage />} />
        <Route path="/login" element={<LocalizacaoAtual />} />
      </Routes>,
      { status: "carregando" },
      "/jogos/farol-de-cobre",
    );
    const comprar = await screen.findByRole("button", { name: "Comprar" });
    expect(comprar).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Alugar" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(comprar);
    await userEvent.click(screen.getByRole("button", { name: "Alugar" }));
    expect(screen.queryByTestId("local")).toBeNull();
  });

  test("jogo já no carrinho abre como No carrinho", async () => {
    api({ noCarrinho: true });
    abrir(logado);
    expect(await screen.findByRole("button", { name: "No carrinho" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("na_biblioteca mostra Na sua biblioteca", async () => {
    api({ jogo: detalhe({ na_biblioteca: true }) });
    abrir(logado);
    expect(await screen.findByRole("button", { name: "Na sua biblioteca" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("anônimo vai para o login com volta", async () => {
    api();
    renderComAuth(
      <Routes>
        <Route path="/jogos/:slug" element={<GameDetailPage />} />
        <Route path="/login" element={<LocalizacaoAtual />} />
      </Routes>,
      {},
      "/jogos/farol-de-cobre",
    );
    await userEvent.click(await screen.findByRole("button", { name: "Comprar" }));
    expect(await screen.findByTestId("local")).toHaveTextContent("/login?volta=%2Fjogos%2Ffarol-de-cobre");
  });

  test("Alugar abre o painel", async () => {
    api();
    abrir(logado);
    expect(screen.queryByRole("heading", { name: "Alugar Farol de Cobre" })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Alugar" }));
    expect(await screen.findByRole("heading", { name: "Alugar Farol de Cobre" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Período" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Início" })).toHaveValue("10/01/2026");
  });

  test("o painel Alugar fecha quando o jogo entra no carrinho como compra", async () => {
    api();
    abrir(logado);
    await userEvent.click(await screen.findByRole("button", { name: "Alugar" }));
    expect(await screen.findByRole("heading", { name: "Alugar Farol de Cobre" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Comprar" }));
    expect(await screen.findByRole("button", { name: "No carrinho" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Alugar Farol de Cobre" })).toBeNull();
    expect(screen.getByRole("button", { name: "Alugar" })).toHaveAttribute("aria-disabled", "true");
  });

  test("jogo comprado desativa Alugar", async () => {
    api({ jogo: detalhe({ na_biblioteca: true }) });
    abrir(logado);
    const alugar = await screen.findByRole("button", { name: "Alugar" });
    expect(alugar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(alugar);
    expect(screen.queryByRole("heading", { name: "Alugar Farol de Cobre" })).toBeNull();
  });

  test("no carrinho como compra desativa Alugar com a dica", async () => {
    api({ noCarrinho: true });
    abrir(logado);
    const alugar = await screen.findByRole("button", { name: "Alugar" });
    await waitFor(() => expect(alugar).toHaveAttribute("aria-disabled", "true"));
    expect(alugar).toHaveAccessibleDescription("Este jogo está no carrinho para compra.");
    await userEvent.click(alugar);
    expect(screen.queryByRole("heading", { name: "Alugar Farol de Cobre" })).toBeNull();
  });

  test("no carrinho como aluguel vira No carrinho", async () => {
    api({ comoAluguel: true });
    abrir(logado);
    // "Comprar" e "Alugar" mostram "No carrinho".
    const botoes = await screen.findAllByRole("button", { name: "No carrinho" });
    expect(botoes).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Alugar" })).toBeNull();
    for (const b of botoes) expect(b).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(botoes[1]!);
    expect(screen.queryByRole("heading", { name: "Alugar Farol de Cobre" })).toBeNull();
  });

  test("aluguel ativo abre o painel em modo renovação", async () => {
    api({
      jogo: detalhe({ aluguel_atual: { id: "r1", status: "ativo", vence_em: "2026-01-12T03:00:00.000Z" } }),
    });
    abrir(logado);
    await userEvent.click(await screen.findByRole("button", { name: "Alugar" }));
    expect(await screen.findByText("Alugado até 11/01/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Renovar" })).toBeInTheDocument();
  });

  test("anônimo vai para o login no Alugar", async () => {
    api();
    renderComAuth(
      <Routes>
        <Route path="/jogos/:slug" element={<GameDetailPage />} />
        <Route path="/login" element={<LocalizacaoAtual />} />
      </Routes>,
      {},
      "/jogos/farol-de-cobre",
    );
    await userEvent.click(await screen.findByRole("button", { name: "Alugar" }));
    expect(await screen.findByTestId("local")).toHaveTextContent("/login?volta=%2Fjogos%2Ffarol-de-cobre");
  });

  test("galeria troca a imagem por miniatura e setas", async () => {
    api();
    abrir();
    const galeria = await screen.findByRole("region", { name: "Galeria de Farol de Cobre" });
    const principal = () => within(galeria).getAllByRole("img")[0]!;
    expect(principal()).toHaveAccessibleName("Capa de Farol de Cobre");
    const miniaturas = within(galeria).getAllByRole("button", { name: /^Ver imagem/ });
    expect(miniaturas).toHaveLength(4);
    expect(miniaturas[0]).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(miniaturas[2]!);
    expect(principal()).toHaveAccessibleName("Imagem 2 de Farol de Cobre");
    expect(miniaturas[2]).toHaveAttribute("aria-pressed", "true");
    expect(miniaturas[0]).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(within(galeria).getByRole("button", { name: "Próxima imagem" }));
    expect(principal()).toHaveAccessibleName("Imagem 3 de Farol de Cobre");
    await userEvent.click(within(galeria).getByRole("button", { name: "Próxima imagem" }));
    expect(principal()).toHaveAccessibleName("Capa de Farol de Cobre");
    await userEvent.click(within(galeria).getByRole("button", { name: "Imagem anterior" }));
    expect(principal()).toHaveAccessibleName("Imagem 3 de Farol de Cobre");
  });

  test("avaliações: esqueleto e depois lista; Ver mais carrega a próxima", async () => {
    const { soltar } = api({ avaliacoes: 7, segurarAvaliacoes: true });
    abrir();
    const secao = await screen.findByRole("region", { name: "Avaliações" });
    expect(secao.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(within(secao).getByText("Carregando avaliações...")).toBeInTheDocument();
    soltar();
    await waitFor(() => expect(within(secao).getAllByRole("article")).toHaveLength(5));
    expect(
      within(within(secao).getAllByRole("article")[0]!).getByRole("img", { name: "Nota 4 de 5" }),
    ).toBeInTheDocument();
    expect(secao.querySelector('[aria-busy="true"]')).toBeNull();
    await userEvent.click(within(secao).getByRole("button", { name: "Ver mais avaliações" }));
    await waitFor(() => expect(within(secao).getAllByRole("article")).toHaveLength(7));
    expect(within(secao).queryByRole("button", { name: "Ver mais avaliações" })).toBeNull();
  });

  test("logado: envia avaliação e ela aparece no topo", async () => {
    const { fetchMock } = api();
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "5 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "Muito bom");
    expect(within(form).getByText("9/500")).toBeInTheDocument();
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    const secao = screen.getByRole("region", { name: "Avaliações" });
    await waitFor(() => expect(within(secao).getAllByRole("article")[0]).toHaveTextContent("Muito bom"));
    const post = fetchMock.mock.calls.find((c) => c[1]?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({ nota: 5, comentario: "Muito bom" });
    expect(within(form).getByLabelText("Comentário")).toHaveValue("");
  });

  test("aberto pelo id (/jogos/7): avaliar não recarrega a página e o aviso fica", async () => {
    const { fetchMock } = api();
    // A releitura do jogo fica segura: enquanto isso, a tela não pode virar "Carregando".
    let soltarJogo = () => {};
    const jogoSeguro = new Promise<void>((r) => (soltarJogo = r));
    let leiturasDoJogo = 0;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/games/7" && ++leiturasDoJogo > 1) await jogoSeguro;
      return fetchMock(url, init);
    });
    abrir(logado, "/jogos/7");
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "5 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "Muito bom");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    const secao = screen.getByRole("region", { name: "Avaliações" });
    await waitFor(() => expect(within(secao).getAllByRole("article")[0]).toHaveTextContent("Muito bom"));
    await waitFor(() => expect(leiturasDoJogo).toBe(2));
    expect(form).toBeInTheDocument();
    expect(within(form).getByRole("status")).toHaveTextContent("Avaliação enviada");
    await act(async () => {
      soltarJogo();
      await jogoSeguro;
    });
    expect(form).toBeInTheDocument();
    expect(within(form).getByRole("status")).toHaveTextContent("Avaliação enviada");
  });

  test("contador do comentário: espaços das pontas não contam; emoji vale 2, como no servidor", async () => {
    api();
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.type(within(form).getByLabelText("Comentário"), "  ab  ");
    expect(within(form).getByText("2/500")).toBeInTheDocument();
    await userEvent.type(within(form).getByLabelText("Comentário"), "😀");
    expect(within(form).getByText("6/500")).toBeInTheDocument();
  });

  test("sem nota ou comentário: erros no formulário e nada enviado", async () => {
    const { fetchMock } = api();
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.type(within(form).getByLabelText("Comentário"), "   ");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    expect(await within(form).findByText("Escolha uma nota de 1 a 5.")).toBeInTheDocument();
    expect(within(form).getByText("O comentário não pode ficar vazio.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some((c) => c[1]?.method === "POST")).toBe(false);
  });

  test("409 em role=alert", async () => {
    api({ post: 409 });
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "3 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "De novo");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Você já avaliou este jogo.");
  });

  test("anônimo: Entre para avaliar com volta", async () => {
    api();
    abrir();
    const link = await screen.findByRole("link", { name: "Entre para avaliar" });
    expect(link).toHaveAttribute("href", "/login?volta=%2Fjogos%2Ffarol-de-cobre");
    expect(screen.queryByRole("form", { name: "Avaliar este jogo" })).toBeNull();
  });

  test("404", async () => {
    api({ jogo: null });
    abrir();
    expect(await screen.findByText("Jogo não encontrado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos os jogos" })).toHaveAttribute("href", "/jogos");
  });

  test("promoção termina em N dias só logado", async () => {
    const promo = detalhe({
      em_promocao: true,
      preco_promocional: 59.9,
      promocao_termina_em: "2026-01-12T13:00:00.000Z",
    });
    api({ jogo: promo, agora: "2026-01-10T12:00:00.000Z" });
    abrir(logado);
    expect(await screen.findByText("Promoção termina em 3 dias")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s59,90/)).toBeInTheDocument();
    cleanup();

    api({ jogo: { ...promo, promocao_termina_em: null } });
    abrir();
    expect(await screen.findByText("Em promoção")).toBeInTheDocument();
    expect(screen.queryByText(/Promoção termina em/)).toBeNull();
  });

  test("tela sem data-testid", async () => {
    api();
    const { container } = abrir(logado);
    await screen.findByRole("form", { name: "Avaliar este jogo" });
    await waitFor(() => expect(screen.getAllByRole("article").length).toBeGreaterThan(0));
    expect(container.querySelector("[data-testid]")).toBeNull();
  });

  test("botão da lista de desejos: anônimo vai ao login; logado mostra o estado do jogo", async () => {
    api();
    abrir();
    expect(await screen.findByRole("button", { name: "Adicionar à lista de desejos" })).toBeInTheDocument();
    cleanup();
    api({ jogo: detalhe({ na_lista_desejos: true }) });
    abrir(logado);
    expect(await screen.findByRole("button", { name: "Na sua lista de desejos" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(document.querySelector("[data-testid]")).toBeNull();
  });
  test("avaliação sem resposta: texto de conexão; Tentar de novo relê as avaliações e reenvia", async () => {
    const { fetchMock } = api();
    const base = fetchMock.getMockImplementation()!;
    let falhou = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (url.startsWith("/api/games/farol-de-cobre/reviews") && init?.method === "POST" && !falhou) {
        falhou = true;
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "4 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "Bom demais");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    const antes = fetchMock.mock.calls.length;
    await userEvent.click(within(form).getByRole("button", { name: "Tentar de novo" }));
    expect(await within(form).findByText("Avaliação enviada.")).toBeInTheDocument();
    const depois = fetchMock.mock.calls.slice(antes).map(([u, i]) => `${i?.method ?? "GET"} ${u}`);
    const leitura = depois.findIndex((c) => c.startsWith("GET /api/games/farol-de-cobre/reviews"));
    const envio = depois.findIndex((c) => c.startsWith("POST /api/games/farol-de-cobre/reviews"));
    expect(leitura).toBeGreaterThanOrEqual(0);
    expect(leitura).toBeLessThan(envio);
  });

  test("avaliação sem resposta que o servidor gravou: relidas as avaliações, não reenvia", async () => {
    const { fetchMock } = api();
    const base = fetchMock.getMockImplementation()!;
    let falhou = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (url.startsWith("/api/games/farol-de-cobre/reviews") && init?.method === "POST" && !falhou) {
        falhou = true;
        await base(url, init); // o servidor grava, mas a resposta não chega
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "4 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "Bom demais");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    await userEvent.click(await within(form).findByRole("button", { name: "Tentar de novo" }));
    expect(await within(form).findByText("Avaliação enviada.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(1);
    const secao = screen.getByRole("region", { name: "Avaliações" });
    await waitFor(() => expect(within(secao).getAllByRole("article")[0]).toHaveTextContent("Bom demais"));
  });

  test("avaliação gravada fora da página 1: o Tentar de novo procura em todas as páginas e não reenvia", async () => {
    const { fetchMock } = api({ novaNoFim: true });
    const base = fetchMock.getMockImplementation()!;
    let falhou = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (url.startsWith("/api/games/farol-de-cobre/reviews") && init?.method === "POST" && !falhou) {
        falhou = true;
        await base(url, init);
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir(logado);
    const form = await screen.findByRole("form", { name: "Avaliar este jogo" });
    await userEvent.click(within(form).getByRole("radio", { name: "4 estrelas" }));
    await userEvent.type(within(form).getByLabelText("Comentário"), "Bom demais");
    await userEvent.click(within(form).getByRole("button", { name: "Enviar avaliação" }));
    await userEvent.click(await within(form).findByRole("button", { name: "Tentar de novo" }));
    expect(await within(form).findByText("Avaliação enviada.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(1);
  });
});
