import type { AppNotification } from "@gamebug/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { ligarVariacoes, logado, ME_QA } from "@/catalog/test-utils";
import { LIVE_OFF, REPLAY_ALL } from "@/presentation/ids";
import { mockApi } from "@/test/api";
import { FakeEventSource } from "@/test/event-source";
import { useIncidentEvents, useNotifications } from "./NotificationsProvider";
import { ComNotificacoes, lista, notificacao } from "./test-notifications";

function UltimoIncidente() {
  const e = useIncidentEvents();
  return <p>incidente: {e ? `${e.tipo} ${e.status}` : "nenhum"}</p>;
}

function Contagem() {
  const { lista } = useNotifications();
  return <p>não lidas: {lista ? lista.nao_lidas : "-"}</p>;
}

function arvore(auth: Partial<AuthValue>, client: QueryClient) {
  const value: AuthValue = { status: "anonimo", me: null, login: vi.fn(), logout: vi.fn(), ...auth };
  return (
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={value}>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ComNotificacoes>
            <UltimoIncidente />
            <Contagem />
          </ComNotificacoes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

function montar(itens: AppNotification[] = [], auth: Partial<AuthValue> = logado) {
  const fetchMock = mockApi({
    "GET /notifications": { status: 200, body: lista(itens) },
    "GET /auth/me": { status: 200, body: ME_QA },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(arvore(auth, client));
  return { fetchMock, rerender: (a: Partial<AuthValue>) => r.rerender(arvore(a, client)) };
}

const listagens = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/notifications").length;

function canal(): FakeEventSource {
  const es = FakeEventSource.ultima();
  if (!es) throw new Error("canal não foi aberto");
  return es;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("NotificationsProvider", () => {
  test("com login, abre o canal; sem login, não abre; ao sair, fecha", () => {
    const { rerender } = montar();
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(canal().url).toBe("/api/notifications/stream");
    rerender({ status: "anonimo", me: null });
    expect(canal().readyState).toBe(FakeEventSource.CLOSED);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  test("login com outro usuário sem sair: fecha o canal da sessão anterior, abre outro e relista", async () => {
    let itens = [notificacao(1), notificacao(2)];
    const fetchMock = mockApi({
      "GET /notifications": () => ({ status: 200, body: lista(itens) }),
      "GET /auth/me": { status: 200, body: ME_QA },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const r = render(arvore(logado, client));
    expect(await screen.findByText("não lidas: 2")).toBeInTheDocument();
    const deA = canal();
    act(() => deA.emitOpen());
    act(() =>
      deA.emit("incidente", {
        tipo: "fora_do_ar",
        aviso_em: null,
        inicio: "x",
        fim: "y",
        status: "em_andamento",
      }),
    );
    act(() => deA.emit("notificacao", notificacao(3), "3"));
    expect(screen.getByText("Pedido GB-0003 confirmado")).toBeInTheDocument();

    itens = [];
    const meB = { ...ME_QA, sessao: { ...ME_QA.sessao, id: "0b6c3f1e-2a4d-4e8b-9c7f-5d1a2b3c4d5e" } };
    r.rerender(arvore({ status: "logado", me: meB }, client));

    expect(deA.readyState).toBe(FakeEventSource.CLOSED);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(canal()).not.toBe(deA);
    expect(screen.getByText("incidente: nenhum")).toBeInTheDocument();
    expect(await screen.findByText("não lidas: 0")).toBeInTheDocument();
    expect(listagens(fetchMock)).toBe(2);
    // O canal da sessão nova entrega e vira toast.
    act(() => canal().emitOpen());
    act(() => canal().emit("notificacao", notificacao(4), "1"));
    expect(screen.getByText("Pedido GB-0004 confirmado")).toBeInTheDocument();
  });

  test("visitante sem login: sem canal e sem listagem", () => {
    const { fetchMock } = montar([], { status: "anonimo", me: null });
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(listagens(fetchMock)).toBe(0);
  });

  test("notificação da listagem não vira toast; a que chega ao vivo, sim", async () => {
    const { fetchMock } = montar([notificacao(1)]);
    await waitFor(() => expect(listagens(fetchMock)).toBe(1));
    act(() => canal().emitOpen());
    expect(screen.queryByText("Pedido GB-0001 confirmado")).toBeNull();
    act(() => canal().emit("notificacao", notificacao(2), "2"));
    const toast = screen.getByText("Pedido GB-0002 confirmado");
    expect(toast.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
  });

  test("manutenção programada vira toast assertivo", () => {
    montar();
    act(() => canal().emitOpen());
    act(() =>
      canal().emit(
        "notificacao",
        notificacao(3, {
          tipo: "manutencao_programada",
          titulo: "Manutenção programada",
          mensagem: "O site entra em manutenção em 30 segundos.",
          link: null,
        }),
        "3",
      ),
    );
    expect(screen.getByText("Manutenção programada").closest("[aria-live]")).toHaveAttribute(
      "aria-live",
      "assertive",
    );
  });

  test("a reconexão relista e não repete o toast já mostrado", async () => {
    const { fetchMock } = montar([notificacao(1)]);
    await waitFor(() => expect(listagens(fetchMock)).toBe(1));
    act(() => canal().emitOpen());
    act(() => canal().emit("notificacao", notificacao(2), "2"));
    act(() => canal().emitError());
    act(() => canal().emitOpen());
    // O canal reenvia o que veio depois do Last-Event-ID; a tela já mostrou a 2.
    act(() => canal().emit("notificacao", notificacao(2), "2"));
    await waitFor(() => expect(listagens(fetchMock)).toBe(2));
    expect(screen.getAllByText("Pedido GB-0002 confirmado")).toHaveLength(1);
    expect(screen.queryByText("Pedido GB-0001 confirmado")).toBeNull();
  });

  test("com a variação REPLAY_ALL, a reconexão mostra de novo as não lidas", async () => {
    ligarVariacoes(REPLAY_ALL);
    const { fetchMock } = montar([notificacao(1), notificacao(2), notificacao(3, { lida: true })]);
    await waitFor(() => expect(listagens(fetchMock)).toBe(1));
    act(() => canal().emitOpen());
    act(() => canal().emit("notificacao", notificacao(4), "4"));
    // A variação liga de forma assíncrona (hash das flags).
    await new Promise((r) => setTimeout(r, 20));
    act(() => canal().emitError());
    act(() => canal().emitOpen());
    expect(await screen.findByText("Pedido GB-0001 confirmado")).toBeInTheDocument();
    expect(screen.getByText("Pedido GB-0002 confirmado")).toBeInTheDocument();
    expect(screen.queryByText("Pedido GB-0003 confirmado")).toBeNull();
  });

  test("com a variação LIVE_OFF, o toast aparece fora de qualquer aria-live", async () => {
    ligarVariacoes(LIVE_OFF);
    montar();
    await new Promise((r) => setTimeout(r, 20));
    act(() => canal().emitOpen());
    act(() => canal().emit("notificacao", notificacao(5), "5"));
    expect(screen.getByText("Pedido GB-0005 confirmado")).toBeInTheDocument();
    expect(document.querySelector("[aria-live]")).toBeNull();
    expect(document.querySelector('[role="status"]')).toBeNull();
  });

  test("o evento incidente fica disponível em useIncidentEvents", () => {
    montar();
    expect(screen.getByText("incidente: nenhum")).toBeInTheDocument();
    act(() =>
      canal().emit("incidente", {
        tipo: "manutencao",
        aviso_em: "2026-12-12T15:00:00.000Z",
        inicio: "2026-12-12T15:00:30.000Z",
        fim: "2026-12-12T15:01:00.000Z",
        status: "avisado",
      }),
    );
    expect(screen.getByText("incidente: manutencao avisado")).toBeInTheDocument();
  });

  test("navegador desistiu de reconectar: confere a sessão e reabre com ?ultimo=", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { fetchMock } = montar();
    act(() => canal().emitOpen());
    act(() => canal().emit("notificacao", notificacao(7), "7"));
    act(() => canal().emitError(true));
    expect(FakeEventSource.instances).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/auth/me")).toBe(true);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(canal().url).toBe("/api/notifications/stream?ultimo=7");
  });

  test("reaberto sem ?ultimo= (nenhum evento antes): a notificação criada com o canal fechado vira toast", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let itens = [notificacao(1)];
    mockApi({
      "GET /notifications": () => ({ status: 200, body: lista(itens) }),
      "GET /auth/me": { status: 200, body: ME_QA },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(arvore(logado, client));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("não lidas: 1")).toBeInTheDocument();
    act(() => canal().emitOpen());
    act(() => canal().emitError(true));
    itens = [notificacao(2), notificacao(1)];
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(canal().url).toBe("/api/notifications/stream");
    act(() => canal().emitOpen());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("Pedido GB-0002 confirmado")).toBeInTheDocument();
    expect(screen.queryByText("Pedido GB-0001 confirmado")).toBeNull();
  });
});
