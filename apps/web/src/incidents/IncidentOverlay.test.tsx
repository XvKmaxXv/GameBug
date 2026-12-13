import { MSG_FORA_DO_AR, MSG_MANUTENCAO } from "@gamebug/shared";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { UNAVAILABLE_EVENT, type UnavailableDetail } from "@/api/client";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { RETRY_MANUAL, VIEW_DROP } from "@/presentation/ids";
import { ToastProvider, Toaster } from "@/realtime/Toaster";
import { IncidentOverlay } from "./IncidentOverlay";

let cliente: QueryClient | null = null;

function Sonda() {
  cliente = useQueryClient();
  return null;
}

const bloqueios: boolean[] = [];

function montar() {
  return renderComAuth(
    <ToastProvider>
      <Sonda />
      <IncidentOverlay onBloqueio={(b) => bloqueios.push(b)}>
        <label>
          Nome
          <input />
        </label>
      </IncidentOverlay>
      <Toaster />
    </ToastProvider>,
    logado,
  );
}

function indisponivel(detail: Partial<UnavailableDetail> = {}) {
  act(() => {
    window.dispatchEvent(
      new CustomEvent<UnavailableDetail>(UNAVAILABLE_EVENT, {
        detail: { motivo: "fora_do_ar", detail: MSG_FORA_DO_AR, retryAfter: 30, ...detail },
      }),
    );
  });
}

/** O `me` responde, em ordem, os status da lista (o último se repete). */
function me(...respostas: { status: number; retryAfter?: number }[]) {
  let n = 0;
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) => {
    const r = respostas[Math.min(n++, respostas.length - 1)]!;
    return Promise.resolve(
      new Response(null, {
        status: r.status,
        headers: r.retryAfter === undefined ? {} : { "Retry-After": String(r.retryAfter) },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const chamadasMe = (fetchMock: ReturnType<typeof me>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/auth/me").length;

const relogio = () =>
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });

const avancar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Espera (em tempo real) as variações lidas do localStorage chegarem à tela. */
const variacoesProntas = () => act(() => new Promise((r) => setTimeout(r, 20)));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  cliente = null;
});

// O desmonte do teste anterior (cleanup) também avisa o fim do bloqueio.
beforeEach(() => {
  bloqueios.length = 0;
});

describe("IncidentOverlay", () => {
  test("o evento mostra o aviso por cima, com o título do motivo, a contagem e o foco no botão", () => {
    relogio();
    me({ status: 200 });
    montar();
    indisponivel({ retryAfter: 30 });
    const aviso = screen.getByRole("alert");
    expect(aviso).toHaveTextContent("O GameBug está fora do ar");
    expect(aviso).toHaveTextContent(MSG_FORA_DO_AR);
    expect(aviso).toHaveTextContent("Tentaremos de novo em 10 s");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toHaveFocus();
    expect(bloqueios).toEqual([true]);
  });

  test("manutenção tem o próprio título", () => {
    relogio();
    me({ status: 200 });
    montar();
    indisponivel({ motivo: "manutencao", detail: MSG_MANUTENCAO, retryAfter: 5 });
    expect(screen.getByRole("alert")).toHaveTextContent("Estamos em manutenção");
    expect(screen.getByRole("alert")).toHaveTextContent("Tentaremos de novo em 5 s");
  });

  test("a página de baixo continua montada, com o valor digitado, e o foco volta a ela", async () => {
    relogio();
    me({ status: 200 });
    montar();
    const campo = screen.getByLabelText("Nome");
    campo.focus();
    fireEvent.change(campo, { target: { value: "Ana Souza" } });
    indisponivel({ retryAfter: 2 });
    expect(screen.getByLabelText("Nome")).toBe(campo);
    expect(campo).toHaveValue("Ana Souza");
    await avancar(2000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Nome")).toBe(campo);
    expect(campo).toHaveValue("Ana Souza");
    expect(campo).toHaveFocus();
    expect(bloqueios).toEqual([true, false]);
  });

  test("a tentativa sai no Retry-After, limitado a 2–10 s", async () => {
    relogio();
    const fetchMock = me({ status: 503, retryAfter: 3 });
    montar();
    indisponivel({ retryAfter: 3 });
    await avancar(2999);
    expect(chamadasMe(fetchMock)).toBe(0);
    await avancar(1);
    expect(chamadasMe(fetchMock)).toBe(1);
    expect(fetchMock.mock.calls[0]![1]).toEqual({ credentials: "include" });
  });

  test("Retry-After abaixo de 2 espera 2 s; acima de 10, espera 10 s", async () => {
    relogio();
    const fetchMock = me({ status: 503, retryAfter: 60 });
    montar();
    indisponivel({ retryAfter: 1 });
    await avancar(1999);
    expect(chamadasMe(fetchMock)).toBe(0);
    await avancar(1);
    expect(chamadasMe(fetchMock)).toBe(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Tentaremos de novo em 10 s");
    await avancar(9999);
    expect(chamadasMe(fetchMock)).toBe(1);
    await avancar(1);
    expect(chamadasMe(fetchMock)).toBe(2);
  });

  test("o me com 200 esconde o aviso, relê os dados e mostra o toast", async () => {
    relogio();
    me({ status: 200 });
    montar();
    const relidos = vi.spyOn(cliente!, "invalidateQueries");
    indisponivel({ retryAfter: 2 });
    await avancar(2000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(relidos).toHaveBeenCalledWith();
    expect(screen.getByText("Conexão restabelecida.")).toBeInTheDocument();
  });

  test("o me com 401 também é a volta (a sessão é tratada pelo resto do site)", async () => {
    relogio();
    me({ status: 401 });
    montar();
    indisponivel({ retryAfter: 2 });
    await avancar(2000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Conexão restabelecida.")).toBeInTheDocument();
  });

  test("503 de novo mantém o aviso e recomeça a contagem pelo novo Retry-After", async () => {
    relogio();
    const fetchMock = me({ status: 503, retryAfter: 4 }, { status: 200 });
    montar();
    indisponivel({ retryAfter: 2 });
    await avancar(2000);
    expect(chamadasMe(fetchMock)).toBe(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Tentaremos de novo em 4 s");
    expect(screen.queryByText("Conexão restabelecida.")).toBeNull();
    await avancar(4000);
    expect(chamadasMe(fetchMock)).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("sem resposta do me: o aviso fica e tenta de novo", async () => {
    relogio();
    const fetchMock = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fetchMock);
    montar();
    indisponivel({ retryAfter: 2 });
    await avancar(2000);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await avancar(2000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('"Tentar de novo" tenta na hora', async () => {
    relogio();
    const fetchMock = me({ status: 200 });
    montar();
    indisponivel({ retryAfter: 30 });
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await avancar(0);
    expect(chamadasMe(fetchMock)).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("eventos repetidos com o aviso aberto: nada remonta, o foco fica, a tentativa não é adiada e o toast sai uma vez", async () => {
    relogio();
    const fetchMock = me({ status: 200 });
    montar();
    const campo = screen.getByLabelText("Nome");
    fireEvent.change(campo, { target: { value: "Ana Souza" } });
    indisponivel({ retryAfter: 10 });
    const botao = screen.getByRole("button", { name: "Tentar de novo" });
    expect(botao).toHaveFocus();

    // O canal tenta reabrir a cada 5 s, e cada tentativa recusada dispara o evento de novo.
    await avancar(5000);
    indisponivel({ retryAfter: 10 });
    indisponivel({ retryAfter: 10 });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBe(botao);
    expect(botao).toHaveFocus();
    expect(screen.getByLabelText("Nome")).toBe(campo);
    expect(campo).toHaveValue("Ana Souza");
    expect(screen.getByRole("alert")).toHaveTextContent("Tentaremos de novo em 5 s");
    expect(bloqueios).toEqual([true]);

    // Um Retry-After menor antecipa a tentativa.
    indisponivel({ retryAfter: 2 });
    expect(screen.getByRole("alert")).toHaveTextContent("Tentaremos de novo em 2 s");
    await avancar(1999);
    expect(chamadasMe(fetchMock)).toBe(0);
    await avancar(1);
    expect(chamadasMe(fetchMock)).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("Conexão restabelecida.")).toHaveLength(1);
    await avancar(30_000);
    expect(chamadasMe(fetchMock)).toBe(1);
  });

  test("com VIEW_DROP, na manutenção a página desmonta e não há aviso", async () => {
    ligarVariacoes(VIEW_DROP);
    const fetchMock = me({ status: 200 });
    montar();
    await variacoesProntas();
    expect(screen.getByLabelText("Nome")).toBeInTheDocument();
    indisponivel({ motivo: "manutencao", detail: MSG_MANUTENCAO });
    expect(screen.queryByLabelText("Nome")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
    expect(chamadasMe(fetchMock)).toBe(0);
  });

  test("com VIEW_DROP, no fora do ar o aviso aparece por cima e a página continua", async () => {
    ligarVariacoes(VIEW_DROP);
    me({ status: 200 });
    montar();
    await variacoesProntas();
    indisponivel();
    expect(screen.getByRole("alert")).toHaveTextContent("O GameBug está fora do ar");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toBeInTheDocument();
  });

  test("com VIEW_DROP e RETRY_MANUAL, o fora do ar mostra o aviso sem tentativa sozinha", async () => {
    ligarVariacoes(VIEW_DROP, RETRY_MANUAL);
    const fetchMock = me({ status: 200 });
    montar();
    await variacoesProntas();
    relogio();
    indisponivel({ retryAfter: 2 });
    expect(screen.getByRole("alert")).toHaveTextContent("O GameBug está fora do ar");
    await avancar(30_000);
    expect(chamadasMe(fetchMock)).toBe(0);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  test("com RETRY_MANUAL, nenhuma tentativa sozinha nem contagem, e o botão não faz nada", async () => {
    ligarVariacoes(RETRY_MANUAL);
    const fetchMock = me({ status: 200 });
    montar();
    await variacoesProntas();
    relogio();
    indisponivel({ retryAfter: 2 });
    expect(screen.getByRole("alert")).toHaveTextContent("O GameBug está fora do ar");
    expect(screen.queryByText(/Tentaremos de novo em/)).toBeNull();
    await avancar(30_000);
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await avancar(0);
    expect(chamadasMe(fetchMock)).toBe(0);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
