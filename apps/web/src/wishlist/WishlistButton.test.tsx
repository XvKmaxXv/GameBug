import type { GameDetail } from "@gamebug/shared";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jogo, logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem, semRespostaUmaVez, sentBody } from "@/test/api";
import { WishlistButton } from "./WishlistButton";

const detalhe = (over: Partial<GameDetail> = {}): GameDetail => ({
  ...jogo({ id: 7, slug: "farol-de-cobre", nome: "Farol de Cobre" }),
  descricao: "x",
  lancamento: "2024-03-15T00:00:00.000Z",
  aluguel: { dias_3: 1, dias_7: 2, dias_14: 3 },
  planos: [],
  promocao_termina_em: null,
  destaque: false,
  na_biblioteca: false,
  na_lista_desejos: false,
  incluso_na_assinatura: false,
  aluguel_atual: null,
  ...over,
});

function Local() {
  const l = useLocation();
  return <p data-testid="local">{`${l.pathname}${l.search}`}</p>;
}

function abrir(g: GameDetail, auth = logado) {
  return renderComAuth(
    <Routes>
      <Route path="/jogos/:slug" element={<WishlistButton jogo={g} />} />
      <Route path="/login" element={<Local />} />
    </Routes>,
    auth,
    "/jogos/farol-de-cobre",
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WishlistButton", () => {
  test("sem login leva ao login com a volta", async () => {
    mockApi({});
    abrir(detalhe(), {});
    await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista de desejos" }));
    expect(screen.getByTestId("local")).toHaveTextContent("/login?volta=%2Fjogos%2Ffarol-de-cobre");
  });

  test("com a sessão carregando não age como visitante: sem botão", () => {
    mockApi({});
    abrir(detalhe({ na_lista_desejos: true }), { status: "carregando" });
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("adicionar: POST, vira Na sua lista de desejos com aria-pressed", async () => {
    const f = mockApi({
      "POST /wishlist": { status: 201, body: {} },
    });
    abrir(detalhe());
    const botao = screen.getByRole("button", { name: "Adicionar à lista de desejos" });
    expect(botao).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(botao);
    const na = await screen.findByRole("button", { name: "Na sua lista de desejos" });
    expect(na).toHaveAttribute("aria-pressed", "true");
    expect(f.mock.calls[0]![0]).toBe("/api/wishlist");
    expect(sentBody(f, 0)).toEqual({ jogo_id: 7 });
  });

  test("já na lista: clicar remove com DELETE", async () => {
    const f = mockApi({ "DELETE /wishlist/7": { status: 204 } });
    abrir(detalhe({ na_lista_desejos: true }));
    const botao = screen.getByRole("button", { name: "Na sua lista de desejos" });
    expect(botao).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(botao);
    expect(await screen.findByRole("button", { name: "Adicionar à lista de desejos" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(f.mock.calls[0]![0]).toBe("/api/wishlist/7");
    expect(f.mock.calls[0]![1]?.method).toBe("DELETE");
  });

  test("409 aparece em alerta e o estado não muda", async () => {
    mockApi({ "POST /wishlist": problem(409, "Sua lista de desejos está cheia (30 jogos).") });
    abrir(detalhe());
    await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista de desejos" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Sua lista de desejos está cheia (30 jogos)."),
    );
    expect(screen.getByRole("button", { name: "Adicionar à lista de desejos" })).toBeInTheDocument();
  });

  test("não tem data-testid", () => {
    mockApi({});
    const { container } = abrir(detalhe());
    expect(container.querySelector("[data-testid]")).toBeNull();
  });
  test("sem resposta: texto de conexão; Tentar de novo relê a lista antes e repete", async () => {
    const fetchMock = mockApi({
      "POST /wishlist": { status: 201, body: {} },
      "GET /wishlist": { status: 200, body: [] },
    });
    const ordem = semRespostaUmaVez(fetchMock, "/api/wishlist", "POST");
    abrir(detalhe());
    await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista de desejos" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    const antes = ordem().length;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("button", { name: "Na sua lista de desejos" })).toBeInTheDocument();
    const depois = ordem().slice(antes);
    expect(depois.indexOf("GET /api/wishlist")).toBeGreaterThanOrEqual(0);
    expect(depois.indexOf("GET /api/wishlist")).toBeLessThan(depois.indexOf("POST /api/wishlist"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("sem resposta, mas o servidor gravou: relida a lista, não envia de novo", async () => {
    const fetchMock = mockApi({
      "POST /wishlist": { status: 201, body: {} },
      "GET /wishlist": {
        status: 200,
        body: [{ jogo_id: 7, nome: "Farol de Cobre", slug: "farol-de-cobre", posicao: 1 }],
      },
    });
    semRespostaUmaVez(fetchMock, "/api/wishlist", "POST");
    abrir(detalhe());
    await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista de desejos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("button", { name: "Na sua lista de desejos" })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([u, i]) => u === "/api/wishlist" && i?.method === "POST"),
    ).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
