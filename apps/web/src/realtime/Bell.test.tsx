import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, ME_QA, renderComAuth } from "@/catalog/test-utils";
import { LIVE_OFF } from "@/presentation/ids";
import { mockApi } from "@/test/api";
import { Bell } from "./Bell";
import { ComNotificacoes, lista, notificacao } from "./test-notifications";
import type { AppNotification } from "@gamebug/shared";

function montar(itens: AppNotification[]) {
  const fetchMock = mockApi({
    "GET /notifications": { status: 200, body: lista(itens) },
    "GET /auth/me": { status: 200, body: ME_QA },
    [`POST /notifications/${itens[0]?.id ?? "x"}/read`]: { status: 204 },
    "POST /notifications/read-all": { status: 204 },
  });
  renderComAuth(
    <ComNotificacoes>
      <Routes>
        <Route path="/" element={<Bell />} />
        <Route path="/pedidos/:id" element={<p>página do pedido</p>} />
      </Routes>
    </ComNotificacoes>,
    logado,
  );
  return fetchMock;
}

const botao = () => screen.getByRole("button", { name: "Notificações" });
const chamadas = (fetchMock: ReturnType<typeof mockApi>, metodo: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") === metodo).map(([url]) => url);

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("Bell", () => {
  test('contador com 3 não lidas: "3" e o texto acessível', async () => {
    montar([notificacao(1), notificacao(2), notificacao(3), notificacao(4, { lida: true })]);
    expect(await screen.findByTestId("notificacoes-contador")).toHaveTextContent(/^3$/);
    expect(botao()).toHaveAccessibleDescription("3 não lidas");
    expect(botao()).toHaveAttribute("data-testid", "header-notificacoes");
    expect(botao()).toHaveAttribute("aria-expanded", "false");
  });

  test('mais de 9 não lidas: "9+"', async () => {
    montar(Array.from({ length: 12 }, (_, i) => notificacao(i + 1)));
    expect(await screen.findByTestId("notificacoes-contador")).toHaveTextContent(/^9\+$/);
    expect(botao()).toHaveAccessibleDescription("12 não lidas");
  });

  test("sem não lidas, não há contador", async () => {
    const fetchMock = montar([notificacao(1, { lida: true })]);
    await waitFor(() => expect(chamadas(fetchMock, "GET")).toContain("/api/notifications"));
    expect(screen.queryByTestId("notificacoes-contador")).toBeNull();
  });

  test("o painel mostra título, mensagem e há N minutos; a não lida fica destacada", async () => {
    montar([notificacao(1), notificacao(2, { lida: true }, 1)]);
    await screen.findByTestId("notificacoes-contador");
    await userEvent.click(botao());
    expect(botao()).toHaveAttribute("aria-expanded", "true");
    const painel = screen.getByRole("dialog", { name: "Notificações" });
    expect(painel).toHaveAttribute("data-testid", "notificacoes-painel");
    const [um, dois] = within(painel).getAllByTestId("notificacao-item");
    expect(um).toHaveTextContent("Pedido GB-0001 confirmado");
    expect(um).toHaveTextContent("Seu pagamento foi aprovado.");
    expect(um).toHaveTextContent("há 5 minutos");
    expect(dois).toHaveTextContent("há 1 minuto");
    expect(um!.className).not.toBe(dois!.className);
  });

  test("o painel mostra só as 20 mais novas", async () => {
    montar(Array.from({ length: 25 }, (_, i) => notificacao(i + 1)));
    await screen.findByTestId("notificacoes-contador");
    await userEvent.click(botao());
    expect(screen.getAllByTestId("notificacao-item")).toHaveLength(20);
  });

  test("clicar numa notificação marca como lida e navega para o link", async () => {
    const fetchMock = montar([notificacao(1)]);
    await screen.findByTestId("notificacoes-contador");
    await userEvent.click(botao());
    await userEvent.click(screen.getByTestId("notificacao-item"));
    expect(await screen.findByText("página do pedido")).toBeInTheDocument();
    expect(chamadas(fetchMock, "POST")).toEqual([`/api/notifications/${notificacao(1).id}/read`]);
  });

  test('"Marcar todas como lidas" zera o contador', async () => {
    const fetchMock = montar([notificacao(1), notificacao(2)]);
    await screen.findByTestId("notificacoes-contador");
    await userEvent.click(botao());
    await userEvent.click(screen.getByTestId("notificacoes-marcar-todas"));
    expect(screen.getByTestId("notificacoes-marcar-todas")).toHaveTextContent("Marcar todas como lidas");
    expect(screen.queryByTestId("notificacoes-contador")).toBeNull();
    expect(chamadas(fetchMock, "POST")).toEqual(["/api/notifications/read-all"]);
  });

  test("painel vazio", async () => {
    const fetchMock = montar([]);
    await waitFor(() => expect(chamadas(fetchMock, "GET")).toContain("/api/notifications"));
    await userEvent.click(botao());
    expect(screen.getByRole("dialog", { name: "Notificações" })).toHaveTextContent(
      "Nenhuma notificação por enquanto.",
    );
  });

  test("Esc fecha o painel e devolve o foco ao sino", async () => {
    montar([notificacao(1)]);
    await userEvent.click(botao());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(botao()).toHaveFocus();
  });

  test("Esc dentro de outro diálogo não fecha o painel do sino", async () => {
    mockApi({
      "GET /notifications": { status: 200, body: lista([notificacao(1)]) },
      "GET /auth/me": { status: 200, body: ME_QA },
    });
    renderComAuth(
      <ComNotificacoes>
        <Bell />
        <div role="dialog" aria-label="Outro diálogo">
          <button type="button">Dentro</button>
        </div>
      </ComNotificacoes>,
      logado,
    );
    await userEvent.click(botao());
    expect(screen.getByRole("dialog", { name: "Notificações" })).toBeInTheDocument();
    screen.getByRole("button", { name: "Dentro" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Notificações" })).toBeInTheDocument();
  });

  test("clique fora fecha o painel e devolve o foco ao sino", async () => {
    montar([notificacao(1)]);
    await userEvent.click(botao());
    await userEvent.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(botao()).toHaveFocus());
  });

  test("com a variação de apresentação, o contador fica sem texto acessível", async () => {
    ligarVariacoes(LIVE_OFF);
    montar([notificacao(1), notificacao(2), notificacao(3)]);
    expect(await screen.findByTestId("notificacoes-contador")).toHaveTextContent("3");
    await waitFor(() => expect(botao()).not.toHaveAttribute("aria-describedby"));
    expect(screen.queryByText("3 não lidas")).toBeNull();
  });
});
