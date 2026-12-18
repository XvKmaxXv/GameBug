import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth, variacoesProntas } from "@/catalog/test-utils";
import { FRAME_SHIFT } from "@/presentation/ids";
import { mockApi, problem } from "@/test/api";
import { PlayPage } from "./PlayPage";

const lib = (comprados: { id: number; slug: string; nome: string }[]) => ({
  comprados: comprados.map((j) => ({
    jogo_id: j.id,
    slug: j.slug,
    nome: j.nome,
    comprado_em: "2026-01-10T12:00:00.000Z",
  })),
  alugados: [],
  do_plano: { acesso: false, jogos: [] },
});

const QA = [
  { id: 1, slug: "arena-de-gelo", nome: "Arena de Gelo" },
  { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" },
  { id: 7, slug: "reino-de-quartzo", nome: "Reino de Quartzo" },
  { id: 9, slug: "torres-de-cristal", nome: "Torres de Cristal" },
];

function api(slug = "noite-sem-lua", biblioteca = lib(QA)) {
  const j = QA.find((x) => x.slug === slug) as (typeof QA)[number];
  return mockApi({
    [`GET /games/${slug}`]: { status: 200, body: { id: j.id, slug: j.slug, nome: j.nome } },
    [`POST /library/${j.id}/play`]: {
      status: 200,
      body: { jogo: j.nome, iniciado_em: "2026-12-06T12:00:00.000Z" },
    },
    "GET /library": { status: 200, body: biblioteca },
  });
}

function abrir(slug = "noite-sem-lua") {
  return renderComAuth(
    <Routes>
      <Route path="/jogar/:slug" element={<PlayPage />} />
      <Route path="/biblioteca" element={<p>Tela da biblioteca</p>} />
    </Routes>,
    logado,
    `/jogar/${slug}`,
  );
}

function mensagem(iframe: HTMLIFrameElement, origin: string, data: unknown) {
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { data, origin, source: iframe.contentWindow }));
  });
}

afterEach(() => {
  localStorage.clear();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PlayPage", () => {
  test("mostra o jogo no iframe, chama o play uma vez e não tem data-testid", async () => {
    const fetchMock = api();
    abrir();
    expect(await screen.findByRole("heading", { level: 1, name: "Noite sem Lua" })).toBeInTheDocument();
    expect(screen.getByText("Jogando agora")).toBeInTheDocument();
    const frame = await screen.findByTitle("Jogo: Noite sem Lua");
    expect(frame).toHaveAttribute("src", "/player/index.html?jogo=noite-sem-lua");
    expect(screen.getByText("Pontuação: 0")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/library/5/play")).toHaveLength(1);
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("aceita pontuação só da mesma origem e do iframe", async () => {
    api();
    abrir();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Jogo: Noite sem Lua");
    mensagem(frame, "https://outro.exemplo", { tipo: "pontuacao", pontos: 9 });
    expect(screen.getByText("Pontuação: 0")).toBeInTheDocument();
    mensagem(frame, window.location.origin, { tipo: "pontuacao", pontos: 3 });
    expect(screen.getByText("Pontuação: 3")).toBeInTheDocument();
  });

  test("tempo de jogo corre desde a abertura", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api();
    abrir();
    await screen.findByTitle("Jogo: Noite sem Lua");
    expect(screen.getByText("Tempo de jogo: 00:00")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(65_000);
    });
    expect(screen.getByText("Tempo de jogo: 01:05")).toBeInTheDocument();
  });

  test("trocar de jogo pela URL zera pontos e tempo e pede o play do novo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = mockApi({
      "GET /games/noite-sem-lua": {
        status: 200,
        body: { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" },
      },
      "GET /games/arena-de-gelo": {
        status: 200,
        body: { id: 1, slug: "arena-de-gelo", nome: "Arena de Gelo" },
      },
      "POST /library/5/play": {
        status: 200,
        body: { jogo: "Noite sem Lua", iniciado_em: "2026-12-06T12:00:00.000Z" },
      },
      "POST /library/1/play": {
        status: 200,
        body: { jogo: "Arena de Gelo", iniciado_em: "2026-12-06T12:00:00.000Z" },
      },
      "GET /library": { status: 200, body: lib(QA) },
    });
    function Ir() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => void navigate("/jogar/arena-de-gelo")}>
          Ir para Arena
        </button>
      );
    }
    renderComAuth(
      <>
        <Ir />
        <Routes>
          <Route path="/jogar/:slug" element={<PlayPage />} />
        </Routes>
      </>,
      logado,
      "/jogar/noite-sem-lua",
    );
    const frame = await screen.findByTitle<HTMLIFrameElement>("Jogo: Noite sem Lua");
    mensagem(frame, window.location.origin, { tipo: "pontuacao", pontos: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    await userEvent.click(screen.getByRole("button", { name: "Ir para Arena" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Arena de Gelo" })).toBeInTheDocument();
    expect(screen.queryByTitle("Jogo: Noite sem Lua")).toBeNull();
    await screen.findByTitle("Jogo: Arena de Gelo");
    expect(screen.getByText("Pontuação: 0")).toBeInTheDocument();
    expect(screen.getByText("Tempo de jogo: 00:00")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/library/1/play")).toHaveLength(1);
  });

  test("o tempo de jogo só começa quando o jogo abre", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let liberar: () => void = () => {};
    const fetchMock = api();
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (u: string, init: RequestInit = {}) => {
      if (u === "/api/library/5/play") await new Promise<void>((r) => (liberar = r));
      return base(u, init);
    });
    abrir();
    await screen.findByRole("heading", { level: 1, name: "Noite sem Lua" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    act(() => liberar());
    await screen.findByTitle("Jogo: Noite sem Lua");
    expect(screen.getByText("Tempo de jogo: 00:00")).toBeInTheDocument();
  });

  test("play 403: alerta, link para a biblioteca e nenhum iframe", async () => {
    mockApi({
      "GET /games/noite-sem-lua": {
        status: 200,
        body: { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" },
      },
      "POST /library/5/play": problem(403, "Seu aluguel expirou."),
      "GET /library": { status: 200, body: lib(QA) },
    });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("Seu aluguel expirou.");
    expect(screen.getByRole("link", { name: "Voltar à biblioteca" })).toHaveAttribute("href", "/biblioteca");
    expect(screen.queryByTitle(/Jogo:/)).toBeNull();
  });

  test("jogo inexistente mostra a página de não encontrado", async () => {
    mockApi({
      "GET /games/x": problem(404, "Jogo não encontrado."),
      "GET /library": { status: 200, body: lib([]) },
    });
    abrir("x");
    expect(await screen.findByText("Página não encontrada.")).toBeInTheDocument();
  });

  test("Sair do jogo vai para a biblioteca", async () => {
    api();
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Sair do jogo" }));
    expect(await screen.findByText("Tela da biblioteca")).toBeInTheDocument();
  });

  test("FRAME_SHIFT: o iframe abre o jogo anterior; o título continua certo", async () => {
    ligarVariacoes(FRAME_SHIFT);
    api();
    abrir();
    expect(await screen.findByRole("heading", { level: 1, name: "Noite sem Lua" })).toBeInTheDocument();
    const frame = await screen.findByTitle("Jogo: Noite sem Lua");
    await waitFor(() => expect(frame).toHaveAttribute("src", "/player/index.html?jogo=arena-de-gelo"));
  });

  test("FRAME_SHIFT: o primeiro dá a volta para o último", async () => {
    ligarVariacoes(FRAME_SHIFT);
    api("arena-de-gelo");
    abrir("arena-de-gelo");
    const frame = await screen.findByTitle("Jogo: Arena de Gelo");
    await waitFor(() => expect(frame).toHaveAttribute("src", "/player/index.html?jogo=torres-de-cristal"));
  });

  test("FRAME_SHIFT com 1 jogo na biblioteca usa o próprio", async () => {
    ligarVariacoes(FRAME_SHIFT);
    api("noite-sem-lua", lib([QA[1]!]));
    abrir();
    const frame = await screen.findByTitle("Jogo: Noite sem Lua");
    await waitFor(() => expect(frame).toHaveAttribute("src", "/player/index.html?jogo=noite-sem-lua"));
  });

  test("busca a biblioteca mesmo sem a variante", async () => {
    const fetchMock = api();
    abrir();
    await screen.findByTitle("Jogo: Noite sem Lua");
    expect(fetchMock.mock.calls.some(([u]) => u === "/api/library")).toBe(true);
  });

  test("espera a biblioteca: sem iframe enquanto pendente e o src nunca muda", async () => {
    ligarVariacoes(FRAME_SHIFT);
    const fetchMock = api();
    let liberar: () => void = () => undefined;
    const porta = new Promise<void>((r) => (liberar = r));
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url === "/api/library" ? porta.then(() => fetchMock(url, init)) : fetchMock(url, init),
    );
    abrir();
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => u === "/api/library/5/play")).toBe(true));
    await screen.findByRole("heading", { level: 1, name: "Noite sem Lua" });
    expect(screen.queryByTitle(/Jogo:/)).toBeNull();
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    liberar();
    const frame = await screen.findByTitle("Jogo: Noite sem Lua");
    expect(frame).toHaveAttribute("src", "/player/index.html?jogo=arena-de-gelo");
    await variacoesProntas();
    expect(frame).toHaveAttribute("src", "/player/index.html?jogo=arena-de-gelo");
  });

  test("biblioteca que falha abre com o próprio slug", async () => {
    ligarVariacoes(FRAME_SHIFT);
    mockApi({
      "GET /games/noite-sem-lua": {
        status: 200,
        body: { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" },
      },
      "POST /library/5/play": {
        status: 200,
        body: { jogo: "Noite sem Lua", iniciado_em: "2026-12-06T12:00:00.000Z" },
      },
      "GET /library": problem(500, "Erro."),
    });
    abrir();
    const frame = await screen.findByTitle("Jogo: Noite sem Lua");
    expect(frame).toHaveAttribute("src", "/player/index.html?jogo=noite-sem-lua");
  });

  test("play 404: alerta, link para a biblioteca e nenhum iframe", async () => {
    mockApi({
      "GET /games/noite-sem-lua": {
        status: 200,
        body: { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" },
      },
      "POST /library/5/play": problem(404, "Jogo não encontrado na sua biblioteca."),
      "GET /library": { status: 200, body: lib(QA) },
    });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("Jogo não encontrado na sua biblioteca.");
    expect(screen.getByRole("link", { name: "Voltar à biblioteca" })).toHaveAttribute("href", "/biblioteca");
    expect(screen.queryByTitle(/Jogo:/)).toBeNull();
  });
});
