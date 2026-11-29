import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, apiFetch, apiPost, SESSION_EXPIRED_EVENT } from "./client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const problem401 = () =>
  json(401, {
    type: "about:blank",
    title: "Não autenticado",
    status: 401,
    detail: "Sessão expirada ou inválida.",
  });

afterEach(() => vi.unstubAllGlobals());

describe("renovação silenciosa", () => {
  test("401 → refresh → repete e devolve o dado", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem401())
      .mockResolvedValueOnce(json(200, { access_token: "x" }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("/cart")).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls.map((c) => c[0] as string)).toEqual([
      "/api/cart",
      "/api/auth/refresh",
      "/api/cart",
    ]);
    expect((fetchMock.mock.calls[1]![1] as RequestInit).method).toBe("POST");
  });

  test("duas chamadas 401 simultâneas → um refresh só", async () => {
    let refreshes = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/auth/refresh") {
        refreshes++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { access_token: "x" });
      }
      return refreshes === 0 ? problem401() : json(200, { url });
    });
    vi.stubGlobal("fetch", fetchMock);
    const [a, b] = await Promise.all([apiFetch("/a"), apiFetch("/b")]);
    expect(a).toEqual({ url: "/api/a" });
    expect(b).toEqual({ url: "/api/b" });
    expect(refreshes).toBe(1);
  });

  test("refresh falha → evento gb:sessao-expirada e ApiError 401", async () => {
    // Rota protegida: continua 401 também na nova tentativa sem cookies.
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(problem401()));
    const ouvinte = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, ouvinte);
    const erro = await apiFetch("/cart").catch((e: unknown) => e);
    window.removeEventListener(SESSION_EXPIRED_EVENT, ouvinte);
    expect(SESSION_EXPIRED_EVENT).toBe("gb:sessao-expirada");
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(401);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  test("GET de rota aberta com a sessão morta: refaz uma vez sem cookies, como visitante, e avisa a expiração", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem401())
      .mockResolvedValueOnce(problem401())
      .mockResolvedValueOnce(json(200, { itens: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const ouvinte = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, ouvinte);
    const dados = await apiFetch("/games");
    window.removeEventListener(SESSION_EXPIRED_EVENT, ouvinte);
    expect(dados).toEqual({ itens: [] });
    expect(fetchMock.mock.calls.map((c) => c[0] as string)).toEqual([
      "/api/games",
      "/api/auth/refresh",
      "/api/games",
    ]);
    expect((fetchMock.mock.calls[2]![1] as RequestInit).credentials).toBe("omit");
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  test("POST com a sessão morta não é refeito sem cookies", async () => {
    const fetchMock = vi.fn().mockResolvedValue(problem401());
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiPost("/games/1/reviews", { nota: 5 })).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test.each(["/auth/login", "/auth/refresh", "/auth/logout", "/auth/register"])(
    "401 de %s não tenta refresh",
    async (path) => {
      const fetchMock = vi.fn().mockResolvedValue(problem401());
      vi.stubGlobal("fetch", fetchMock);
      await expect(apiFetch(path, { method: "POST" })).rejects.toBeInstanceOf(ApiError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
});
