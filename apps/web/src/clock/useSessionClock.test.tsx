import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { apiFetch, CLOCK_EVENT } from "@/api/client";
import { mockApi } from "@/test/api";
import { useSessionClock } from "./useSessionClock";

const avisar = (agora: string) =>
  act(() => {
    window.dispatchEvent(new CustomEvent<string>(CLOCK_EVENT, { detail: agora }));
  });

function Tela({ ler }: { ler: () => Promise<number> }) {
  useSessionClock();
  const q = useQuery({ queryKey: ["contador"], queryFn: ler });
  return <p>leituras {q.data ?? 0}</p>;
}

function abrir() {
  let n = 0;
  const ler = vi.fn(() => Promise.resolve(++n));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  render(
    <QueryClientProvider client={client}>
      <Tela ler={ler} />
    </QueryClientProvider>,
  );
  return ler;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("relógio da sessão", () => {
  test("o relógio avançou (pela API): as consultas são relidas, mesmo dentro do staleTime", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00:00.000Z") });
    const ler = abrir();
    await screen.findByText("leituras 1");
    avisar("2026-01-10T12:00:00.000Z");
    avisar("2026-01-10T12:00:01.000Z");
    expect(ler).toHaveBeenCalledTimes(1);
    avisar("2026-01-11T12:00:00.000Z");
    await screen.findByText("leituras 2");
  });

  test("a hora andando junto com a do computador não relê nada", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00:00.000Z") });
    const ler = abrir();
    await screen.findByText("leituras 1");
    avisar("2026-01-10T12:00:00.000Z");
    vi.setSystemTime(new Date("2026-12-18T12:10:00.000Z"));
    avisar("2026-01-10T12:10:02.000Z");
    expect(ler).toHaveBeenCalledTimes(1);
  });

  test("apiFetch avisa a hora de /auth/me e do carrinho", async () => {
    mockApi({
      "GET /auth/me": { status: 200, body: { sessao: { agora: "2026-01-10T12:00:00.000Z" } } },
      "GET /cart": { status: 200, body: { itens: [], agora: "2026-01-11T08:00:00.000Z" } },
    });
    const ouvidas: string[] = [];
    const ouvir = (e: Event) => ouvidas.push((e as CustomEvent<string>).detail);
    window.addEventListener(CLOCK_EVENT, ouvir);
    await apiFetch("/auth/me");
    await apiFetch("/cart");
    await waitFor(() => expect(ouvidas).toEqual(["2026-01-10T12:00:00.000Z", "2026-01-11T08:00:00.000Z"]));
    window.removeEventListener(CLOCK_EVENT, ouvir);
  });
});
