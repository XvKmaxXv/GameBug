import type { Rental } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation, useParams } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jogo, ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { cart } from "@/commerce/test-cart";
import { DATE_ORDER, LIST_QUIET } from "@/presentation/ids";
import { mockApi, problem, semRespostaUmaVez } from "@/test/api";
import { LibraryPage, normalizeSearch } from "./LibraryPage";

function JogarFalso() {
  return <p>Tela do jogo {useParams().slug}</p>;
}

let urlAtual = "";

function EspiaUrl() {
  const { pathname, search } = useLocation();
  urlAtual = pathname + search;
  return null;
}

function abrir(caminho = "/biblioteca") {
  return renderComAuth(
    <>
      <EspiaUrl />
      <Routes>
        <Route path="/biblioteca" element={<LibraryPage />} />
        <Route path="/jogar/:slug" element={<JogarFalso />} />
      </Routes>
    </>,
    logado,
    caminho,
  );
}

afterEach(() => {
  localStorage.clear();
  cleanup();
  vi.unstubAllGlobals();
});

describe("LibraryPage", () => {
  test("sem resposta da API: alerta com Tentar novamente, que carrega a biblioteca", async () => {
    const f = mockApi({
      "GET /library": {
        status: 200,
        body: {
          comprados: [
            { jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T12:00:00.000Z" },
          ],
          alugados: [],
          do_plano: { acesso: false, jogos: [] },
        },
      },
    });
    semRespostaUmaVez(f, "/api/library");
    abrir();
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível carregar a biblioteca.");
    await userEvent.click(within(alerta).getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("link", { name: /Estrela/ })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("biblioteca lista e vazia", async () => {
    mockApi({
      "GET /library": {
        status: 200,
        body: {
          comprados: [
            { jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T12:00:00.000Z" },
          ],
          alugados: [],
          do_plano: { acesso: false, jogos: [] },
        },
      },
    });
    abrir();
    const link = await screen.findByRole("link", { name: /Estrela/ });
    expect(link).toHaveAttribute("href", "/jogos/estrela");
    expect(link).toHaveTextContent("Comprado em 10/01/2026");
    expect(screen.getByRole("img", { name: /Estrela/ })).toBeInTheDocument();
    expect(document.querySelector("[data-testid]")).toBeNull();
    cleanup();

    mockApi({
      "GET /library": {
        status: 200,
        body: {
          comprados: [
            { jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T01:30:00.000Z" },
          ],
          alugados: [],
          do_plano: { acesso: false, jogos: [] },
        },
      },
    });
    abrir();
    expect(await screen.findByRole("link", { name: /Estrela/ })).toHaveTextContent("Comprado em 09/01/2026");
    cleanup();

    mockApi({
      "GET /library": {
        status: 200,
        body: { comprados: [], alugados: [], do_plano: { acesso: false, jogos: [] } },
      },
    });
    abrir();
    expect(await screen.findByText("Você ainda não tem jogos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os jogos" })).toHaveAttribute("href", "/jogos");
  });
});

const LIB = {
  comprados: [{ jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T12:00:00.000Z" }],
  alugados: [],
  do_plano: { acesso: false, jogos: [] },
};

function aluguel(over: Partial<Rental>): Rental {
  return {
    id: "r1",
    jogo_id: 5,
    slug: "noite-sem-lua",
    nome: "Noite sem Lua",
    status: "ativo",
    inicio: "2026-12-01",
    ultimo_dia: "2026-12-07",
    comeca_em: "2026-12-01T03:00:00.000Z",
    vence_em: "2026-12-08T03:00:00.000Z",
    dias_restantes: 2,
    encerrado_em: null,
    pedidos: [],
    ...over,
  };
}

const RENTALS: Rental[] = [
  aluguel({}),
  aluguel({
    id: "r2",
    jogo_id: 6,
    slug: "reino-de-quartzo",
    nome: "Reino de Quartzo",
    status: "expirado",
    vence_em: "2026-12-03T03:00:00.000Z",
    dias_restantes: 0,
  }),
  aluguel({
    id: "r3",
    jogo_id: 7,
    slug: "farol",
    nome: "Farol",
    status: "agendado",
    inicio: "2026-12-20",
    comeca_em: "2026-12-20T03:00:00.000Z",
    vence_em: "2026-12-23T03:00:00.000Z",
    dias_restantes: 0,
  }),
];

async function abaAlugados() {
  await userEvent.click(await screen.findByRole("tab", { name: "Alugados" }));
}

describe("LibraryPage: alugados", () => {
  test("abas Comprados e Alugados por teclado", async () => {
    mockApi({ "GET /library": { status: 200, body: LIB }, "GET /rentals": { status: 200, body: RENTALS } });
    abrir();
    const comprados = await screen.findByRole("tab", { name: "Comprados" });
    const alugados = screen.getByRole("tab", { name: "Alugados" });
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(comprados).toHaveAttribute("aria-selected", "true");
    expect(alugados).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();
    comprados.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(alugados).toHaveAttribute("aria-selected", "true");
    expect(alugados).toHaveFocus();
    expect(await screen.findByText("Vence em 08/12/2026 às 00:00")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}");
    expect(comprados).toHaveAttribute("aria-selected", "true");
  });

  test("aria-controls de cada aba aponta para um painel que existe; o inativo fica oculto", async () => {
    mockApi({ "GET /library": { status: 200, body: LIB }, "GET /rentals": { status: 200, body: RENTALS } });
    abrir();
    await screen.findByRole("tab", { name: "Comprados" });
    for (const aba of screen.getAllByRole("tab")) {
      const painel = document.getElementById(aba.getAttribute("aria-controls")!);
      expect(painel).not.toBeNull();
      expect(painel).toHaveAttribute("role", "tabpanel");
      expect(painel!.hidden).toBe(aba.getAttribute("aria-selected") !== "true");
    }
  });

  test("alugados com status e datas certas, em ordem de nome", async () => {
    mockApi({ "GET /library": { status: 200, body: LIB }, "GET /rentals": { status: 200, body: RENTALS } });
    abrir();
    await abaAlugados();
    const itens = (await screen.findAllByRole("listitem")) as [HTMLElement, HTMLElement, HTMLElement];
    expect(itens).toHaveLength(3);
    expect(itens[1]).toHaveTextContent("Noite sem Lua");
    expect(itens[1]).toHaveTextContent("Ativo");
    expect(itens[1]).toHaveTextContent("Vence em 08/12/2026 às 00:00");
    expect(itens[1]).toHaveTextContent("Faltam 2 dias");
    expect(itens[2]).toHaveTextContent("Expirado");
    expect(itens[2]).toHaveTextContent("Expirou em 03/12/2026");
    expect(itens[0]).toHaveTextContent("Agendado");
    expect(itens[0]).toHaveTextContent("Começa em 20/12/2026");
    expect(within(itens[1]).getByRole("img", { name: /Noite sem Lua/ })).toBeInTheDocument();
    expect(within(itens[1]).getByRole("button", { name: "Renovar" })).toBeInTheDocument();
    expect(within(itens[2]).getByRole("link", { name: "Alugar de novo" })).toHaveAttribute(
      "href",
      "/jogos/reino-de-quartzo",
    );
    expect(within(itens[0]).getByRole("button", { name: "Renovar" })).toBeInTheDocument();
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("último dia e dias restantes nunca negativos", async () => {
    mockApi({
      "GET /library": { status: 200, body: LIB },
      "GET /rentals": {
        status: 200,
        body: [aluguel({ dias_restantes: 1 }), aluguel({ id: "r9", dias_restantes: -3 })],
      },
    });
    abrir();
    await abaAlugados();
    const itens = (await screen.findAllByRole("listitem")) as [HTMLElement, HTMLElement, HTMLElement];
    expect(itens[0]).toHaveTextContent("Último dia");
    expect(itens[1]).not.toHaveTextContent("-");
    expect(itens[1]).not.toHaveTextContent(/Faltam/);
  });

  test("Jogar no ativo navega para a tela do jogo; no expirado fica desativado", async () => {
    const fetchMock = mockApi({
      "GET /library": { status: 200, body: LIB },
      "GET /rentals": { status: 200, body: RENTALS },
      "POST /library/5/play": {
        status: 200,
        body: { jogo: "Noite sem Lua", iniciado_em: "2026-12-05T15:00:00Z" },
      },
    });
    abrir();
    await abaAlugados();
    const itens = (await screen.findAllByRole("listitem")) as [HTMLElement, HTMLElement, HTMLElement];
    await userEvent.click(within(itens[1]).getByRole("button", { name: "Jogar" }));
    expect(await screen.findByText("Tela do jogo noite-sem-lua")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/play"))).toBe(false);
    cleanup();
    abrir();
    await abaAlugados();
    const itens2 = (await screen.findAllByRole("listitem")) as [HTMLElement, HTMLElement, HTMLElement];
    itens.splice(0, 3, ...itens2);
    expect(within(itens[2]).getByRole("button", { name: "Jogar" })).toBeDisabled();
    expect(within(itens[0]).getByRole("button", { name: "Jogar" })).toBeDisabled();
  });

  test("Renovar abre o painel de renovação", async () => {
    mockApi({
      "GET /library": { status: 200, body: LIB },
      "GET /rentals": { status: 200, body: RENTALS },
      "GET /cart": { status: 200, body: cart([], { agora: "2026-12-05T15:00:00.000Z" }) },
      "GET /games/noite-sem-lua": {
        status: 200,
        body: {
          ...jogo({ id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" }),
          descricao: "d",
          lancamento: "2024-03-15T00:00:00.000Z",
          aluguel: { dias_3: 13.9, dias_7: 22.9, dias_14: 35.9 },
          planos: [],
          promocao_termina_em: null,
          destaque: false,
          na_biblioteca: false,
          aluguel_atual: { id: "r1", status: "ativo", vence_em: "2026-12-08T03:00:00.000Z" },
        },
      },
    });
    abrir();
    await abaAlugados();
    const itens = (await screen.findAllByRole("listitem")) as [HTMLElement, HTMLElement, HTMLElement];
    await userEvent.click(within(itens[1]).getByRole("button", { name: "Renovar" }));
    expect(await screen.findByRole("heading", { name: "Alugar Noite sem Lua" })).toBeInTheDocument();
    expect(screen.getByText("Alugado até 07/12/2026")).toBeInTheDocument();
    expect(within(itens[1]).getByRole("button", { name: "Renovar" })).toBeInTheDocument();
  });

  test("com DATE_ORDER, datas em MM/DD/AAAA", async () => {
    ligarVariacoes(DATE_ORDER);
    mockApi({ "GET /library": { status: 200, body: LIB }, "GET /rentals": { status: 200, body: RENTALS } });
    abrir();
    await abaAlugados();
    await waitFor(() => expect(screen.getAllByRole("listitem")[1]!).toHaveTextContent("Vence em 12/08/2026"));
    expect(screen.getAllByRole("listitem")[0]!).toHaveTextContent("Começa em 12/20/2026");
  });

  test("carregando; com LIST_QUIET, mostra vazio enquanto carrega", async () => {
    let liberar: (r: Response) => void = () => {};
    const lenta = new Promise<Response>((res) => (liberar = res));
    const base = mockApi({ "GET /library": { status: 200, body: LIB } });
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url === "/api/rentals" ? lenta : base(url, init),
    );
    abrir();
    await abaAlugados();
    expect(await screen.findByText("Carregando...")).toBeInTheDocument();
    liberar(
      new Response(JSON.stringify(RENTALS), { status: 200, headers: { "content-type": "application/json" } }),
    );
    expect(await screen.findByText("Vence em 08/12/2026 às 00:00")).toBeInTheDocument();
    cleanup();

    ligarVariacoes(LIST_QUIET);
    const lenta2 = new Promise<Response>(() => {});
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url === "/api/rentals" ? lenta2 : base(url, init),
    );
    abrir();
    await abaAlugados();
    await waitFor(() => expect(screen.getByText("Você ainda não alugou jogos")).toBeInTheDocument());
    expect(screen.queryByText("Carregando...")).toBeNull();
  });

  test("vazias com link para jogos", async () => {
    mockApi({
      "GET /library": {
        status: 200,
        body: { comprados: [], alugados: [], do_plano: { acesso: false, jogos: [] } },
      },
      "GET /rentals": { status: 200, body: [] },
    });
    abrir();
    expect(await screen.findByText("Você ainda não tem jogos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os jogos" })).toHaveAttribute("href", "/jogos");
    await abaAlugados();
    expect(await screen.findByText("Você ainda não alugou jogos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os jogos" })).toHaveAttribute("href", "/jogos");
  });
});

describe("LibraryPage: do plano", () => {
  const abaPlano = async () => userEvent.click(await screen.findByRole("tab", { name: "Do plano" }));
  const jogos = [{ jogo_id: 31, slug: "noite-sem-lua", nome: "Noite sem Lua" }];

  test("lista os jogos do plano e Jogar inicia", async () => {
    mockApi({
      "GET /library": { status: 200, body: { ...LIB, do_plano: { acesso: true, jogos } } },
      "POST /library/31/play": {
        status: 200,
        body: { jogo: "Noite sem Lua", iniciado_em: "2026-12-06T12:00:00.000Z" },
      },
    });
    abrir();
    await abaPlano();
    expect(await screen.findByRole("link", { name: /Noite sem Lua/ })).toHaveAttribute(
      "href",
      "/jogos/noite-sem-lua",
    );
    await userEvent.click(screen.getByRole("button", { name: "Jogar" }));
    expect(await screen.findByText("Tela do jogo noite-sem-lua")).toBeInTheDocument();
  });

  test("sem assinatura: aviso e link para /assinatura", async () => {
    mockApi({ "GET /library": { status: 200, body: LIB } });
    abrir();
    await abaPlano();
    expect(await screen.findByText("Você não tem uma assinatura ativa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver as assinaturas" })).toHaveAttribute("href", "/assinatura");
  });

  test("pendente: aviso da pendência e Jogar desativado", async () => {
    mockApi({
      "GET /library": { status: 200, body: { ...LIB, do_plano: { acesso: false, jogos } } },
      "GET /subscription": {
        status: 200,
        body: {
          status: "pendente",
          pendente_desde: "2026-12-01",
          motivo_recusa: "Saldo insuficiente.",
        },
      },
    });
    abrir();
    await abaPlano();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não conseguimos cobrar a sua assinatura: Saldo insuficiente. Atualize o cartão até 07/12/2026",
    );
    expect(screen.getByRole("button", { name: "Jogar" })).toBeDisabled();
  });
  test("pendente: o texto genérico não pisca antes do aviso com o prazo", async () => {
    let responder: (r: Response) => void = () => {};
    const fetchMock = mockApi({
      "GET /library": { status: 200, body: { ...LIB, do_plano: { acesso: false, jogos } } },
    });
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((u: string, init: RequestInit = {}) =>
      u.endsWith("/subscription") ? new Promise<Response>((r) => (responder = r)) : base(u, init),
    );
    abrir();
    await abaPlano();
    await screen.findByRole("button", { name: "Jogar" });
    expect(screen.queryByText("Sua assinatura está com pagamento pendente.")).toBeNull();
    responder(
      new Response(
        JSON.stringify({
          status: "pendente",
          pendente_desde: "2026-12-01",
          motivo_recusa: "Saldo insuficiente.",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Atualize o cartão até 07/12/2026");
  });

  test("pendente sem conseguir ler a assinatura: mostra o texto genérico", async () => {
    mockApi({
      "GET /library": { status: 200, body: { ...LIB, do_plano: { acesso: false, jogos } } },
      "GET /subscription": problem(500, "Erro interno."),
    });
    abrir();
    await abaPlano();
    expect(await screen.findByRole("alert")).toHaveTextContent("Sua assinatura está com pagamento pendente.");
  });
});

describe("LibraryPage: busca e ordenação", () => {
  const BUSCA_LIB = {
    comprados: [
      { jogo_id: 1, slug: "zumbi", nome: "Zumbi", comprado_em: "2026-02-01T12:00:00.000Z" },
      { jogo_id: 2, slug: "arena-de-gelo", nome: "Arena de Gelo", comprado_em: "2026-03-01T12:00:00.000Z" },
      {
        jogo_id: 3,
        slug: "cronicas-de-ambar",
        nome: "Crônicas de Âmbar",
        comprado_em: "2026-01-01T12:00:00.000Z",
      },
    ],
    alugados: [],
    do_plano: { acesso: true, jogos: [] },
  };
  const CONHECIDOS = [
    "Arena de Gelo",
    "Crônicas de Âmbar",
    "Zumbi",
    "Arena",
    "Bola",
    "Farol",
    "Noite sem Lua",
    "Reino de Quartzo",
  ];
  const nomes = () =>
    screen
      .getAllByRole("listitem")
      .map(
        (li) => CONHECIDOS.filter((n) => li.textContent?.includes(n)).sort((a, b) => b.length - a.length)[0],
      );
  const mock = () =>
    mockApi({
      "GET /library": { status: 200, body: BUSCA_LIB },
      "GET /rentals": { status: 200, body: RENTALS },
    });

  test("normalizeSearch tira maiúsculas e acentos", () => {
    expect(normalizeSearch("Crônicas de ÂMBAR")).toBe("cronicas de ambar");
  });

  test("campo de busca acima das abas e ordenação com três opções", async () => {
    mock();
    abrir();
    const busca = await screen.findByRole("searchbox", { name: "Buscar na biblioteca" });
    const abas = screen.getByRole("tablist");
    expect(busca.compareDocumentPosition(abas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const ordem = screen.getByRole("combobox", { name: "Ordenar por" });
    expect(
      within(ordem)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Nome (A–Z)", "Nome (Z–A)", "Adicionados recentemente"]);
    expect(ordem).toHaveValue("nome");
    await screen.findByRole("link", { name: /Zumbi/ });
    expect(nomes()).toEqual(["Arena de Gelo", "Crônicas de Âmbar", "Zumbi"]);
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("busca sem diferenciar maiúsculas nem acentos", async () => {
    mock();
    abrir();
    const busca = await screen.findByRole("searchbox", { name: "Buscar na biblioteca" });
    await userEvent.type(busca, "arena");
    expect(nomes()).toEqual(["Arena de Gelo"]);
    await userEvent.clear(busca);
    await userEvent.type(busca, "ARENA");
    expect(nomes()).toEqual(["Arena de Gelo"]);
    await userEvent.clear(busca);
    await userEvent.type(busca, "cronicas");
    expect(nomes()).toEqual(["Crônicas de Âmbar"]);
  });

  test("sem resultado mostra a mensagem com o termo", async () => {
    mock();
    abrir();
    await userEvent.type(await screen.findByRole("searchbox", { name: "Buscar na biblioteca" }), "xyz");
    expect(await screen.findByText('Nenhum jogo encontrado para "xyz".')).toBeInTheDocument();
  });

  test("Nome (Z–A) inverte e Adicionados recentemente põe a compra mais nova primeiro", async () => {
    mock();
    abrir();
    const ordem = await screen.findByRole("combobox", { name: "Ordenar por" });
    await screen.findByRole("link", { name: /Zumbi/ });
    await userEvent.selectOptions(ordem, "Nome (Z–A)");
    expect(nomes()).toEqual(["Zumbi", "Crônicas de Âmbar", "Arena de Gelo"]);
    expect(urlAtual).toContain("ordem=nome_desc");
    await userEvent.selectOptions(ordem, "Adicionados recentemente");
    expect(nomes()).toEqual(["Arena de Gelo", "Zumbi", "Crônicas de Âmbar"]);
    await userEvent.selectOptions(ordem, "Nome (A–Z)");
    expect(urlAtual).not.toContain("ordem");
  });

  test("recentes em Comprados e Alugados", async () => {
    mockApi({
      "GET /library": {
        status: 200,
        body: {
          ...BUSCA_LIB,
          comprados: [
            { jogo_id: 2, slug: "arena", nome: "Arena", comprado_em: "2026-01-01T12:00:00.000Z" },
            { jogo_id: 1, slug: "zumbi", nome: "Zumbi", comprado_em: "2026-02-01T12:00:00.000Z" },
            { jogo_id: 4, slug: "bola", nome: "Bola", comprado_em: "2026-03-01T12:00:00.000Z" },
          ],
        },
      },
      "GET /rentals": {
        status: 200,
        body: [
          { ...RENTALS[0]!, comeca_em: "2026-12-20T03:00:00.000Z" },
          { ...RENTALS[1]!, comeca_em: "2026-12-10T03:00:00.000Z" },
          { ...RENTALS[2]!, comeca_em: "2026-12-01T03:00:00.000Z" },
        ],
      },
    });
    abrir("/biblioteca?ordem=recentes");
    await screen.findByRole("link", { name: /Zumbi/ });
    expect(nomes()).toEqual(["Bola", "Zumbi", "Arena"]);
    await userEvent.click(screen.getByRole("tab", { name: "Alugados" }));
    await screen.findByRole("link", { name: /Farol/ });
    expect(nomes()).toEqual(["Noite sem Lua", "Reino de Quartzo", "Farol"]);
  });

  test("a URL define aba, termo e ordem; mudar a aba mantém a busca", async () => {
    mock();
    abrir("/biblioteca?aba=alugados&busca=noite&ordem=nome_desc");
    expect(await screen.findByRole("tab", { name: "Alugados" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("searchbox", { name: "Buscar na biblioteca" })).toHaveValue("noite");
    expect(screen.getByRole("combobox", { name: "Ordenar por" })).toHaveValue("nome_desc");
    expect(await screen.findByRole("link", { name: /Noite sem Lua/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Farol/ })).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "Comprados" }));
    expect(screen.getByRole("searchbox", { name: "Buscar na biblioteca" })).toHaveValue("noite");
    expect(urlAtual).toContain("busca=noite");
    expect(urlAtual).not.toContain("aba=");
    await userEvent.click(screen.getByRole("tab", { name: "Do plano" }));
    expect(urlAtual).toContain("aba=plano");
    expect(urlAtual).toContain("busca=noite");
  });
});
