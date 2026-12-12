import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, apiFetch, NetworkError, SESSION_EXPIRED_EVENT, UNAVAILABLE_EVENT } from "./client";

function mockFetch(status: number, body: unknown, contentType = "application/json") {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": contentType },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  test("usa a base /api e envia cookies", async () => {
    const fetchMock = mockFetch(200, { status: "ok" });
    await expect(apiFetch<{ status: string }>("/health")).resolves.toEqual({ status: "ok" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/health");
    expect(init.credentials).toBe("include");
  });

  test("erro vira ApiError com o problem details", async () => {
    const problem = {
      type: "about:blank",
      title: "Não encontrado",
      status: 404,
      detail: "Rota inexistente.",
    };
    mockFetch(404, problem, "application/problem+json");
    const erro = await apiFetch("/x").catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(404);
    expect((erro as ApiError).problem).toEqual(problem);
    expect((erro as ApiError).message).toBe("Rota inexistente.");
  });

  test("erro sem corpo JSON ainda vira ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("falhou", { status: 500 })));
    const erro = await apiFetch("/x").catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(500);
  });

  test("fetch rejeitado (sem resposta) vira NetworkError, sem tentar renovar", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("/cart")).rejects.toBeInstanceOf(NetworkError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("502 do proxy vira NetworkError", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Bad Gateway", { status: 502 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("/checkout", { method: "POST" })).rejects.toBeInstanceOf(NetworkError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("outro erro do fetch (ex.: AbortError) passa como está", async () => {
    const abort = new DOMException("cancelado", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abort));
    await expect(apiFetch("/x")).rejects.toBe(abort);
  });

  test("204 devolve undefined", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiFetch("/x")).resolves.toBeUndefined();
  });
});

describe("503 de incidente", () => {
  const indisponivel = (motivo: string, retryAfter = "7") =>
    new Response(
      JSON.stringify({
        type: "about:blank",
        title: "Serviço indisponível",
        status: 503,
        detail: "O GameBug está fora do ar no momento. Tente de novo em instantes.",
        motivo,
      }),
      { status: 503, headers: { "content-type": "application/problem+json", "Retry-After": retryAfter } },
    );

  function ouvir(nome: string) {
    const ouvinte = vi.fn();
    window.addEventListener(nome, ouvinte);
    return { ouvinte, parar: () => window.removeEventListener(nome, ouvinte) };
  }

  test("fora_do_ar: dispara gb:indisponivel com o retryAfter, lança ApiError e não renova", async () => {
    const fetchMock = vi.fn().mockResolvedValue(indisponivel("fora_do_ar"));
    vi.stubGlobal("fetch", fetchMock);
    const indisp = ouvir(UNAVAILABLE_EVENT);
    const expirou = ouvir(SESSION_EXPIRED_EVENT);
    const erro = await apiFetch("/cart").catch((e: unknown) => e);
    indisp.parar();
    expirou.parar();
    expect(UNAVAILABLE_EVENT).toBe("gb:indisponivel");
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(503);
    expect((erro as ApiError).problem.motivo).toBe("fora_do_ar");
    expect(indisp.ouvinte).toHaveBeenCalledTimes(1);
    expect((indisp.ouvinte.mock.calls[0]![0] as CustomEvent).detail).toEqual({
      motivo: "fora_do_ar",
      detail: "O GameBug está fora do ar no momento. Tente de novo em instantes.",
      retryAfter: 7,
    });
    expect(expirou.ouvinte).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.map((c) => c[0] as string)).toEqual(["/api/cart"]);
  });

  test("pagamento_fora: ApiError, sem o evento de indisponível", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(indisponivel("pagamento_fora")));
    const indisp = ouvir(UNAVAILABLE_EVENT);
    const erro = await apiFetch("/checkout", { method: "POST" }).catch((e: unknown) => e);
    indisp.parar();
    expect((erro as ApiError).problem.motivo).toBe("pagamento_fora");
    expect(indisp.ouvinte).not.toHaveBeenCalled();
  });

  test("401 com a renovação respondendo 503: segue como o 503, sem expirar a sessão", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ type: "about:blank", title: "Não autenticado", status: 401, detail: "" }),
          {
            status: 401,
          },
        ),
      )
      .mockResolvedValueOnce(indisponivel("manutencao", "3"));
    vi.stubGlobal("fetch", fetchMock);
    const indisp = ouvir(UNAVAILABLE_EVENT);
    const expirou = ouvir(SESSION_EXPIRED_EVENT);
    const erro = await apiFetch("/cart").catch((e: unknown) => e);
    indisp.parar();
    expirou.parar();
    expect((erro as ApiError).status).toBe(503);
    expect(expirou.ouvinte).not.toHaveBeenCalled();
    expect((indisp.ouvinte.mock.calls[0]![0] as CustomEvent).detail).toMatchObject({
      motivo: "manutencao",
      retryAfter: 3,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
