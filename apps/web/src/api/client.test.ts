import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, apiFetch } from "./client";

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
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("falhou", { status: 502 })));
    const erro = await apiFetch("/x").catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(502);
  });

  test("204 devolve undefined", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiFetch("/x")).resolves.toBeUndefined();
  });
});
