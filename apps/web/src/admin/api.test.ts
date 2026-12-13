import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "@/api/client";
import { mockApi, problem } from "@/test/api";
import { ADMIN_EXPIRED_EVENT, adminDelete, adminFetch, adminPost } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("adminFetch", () => {
  test("chama /api/admin com os cookies e devolve o corpo", async () => {
    const fetchMock = mockApi({ "GET /admin/me": { status: 200, body: { usuario: "admin" } } });
    await expect(adminFetch("/me")).resolves.toEqual({ usuario: "admin" });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/me",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  test("401 fora do login dispara gb:admin-expirou e não tenta renovar", async () => {
    const fetchMock = mockApi({ "GET /admin/sessions": problem(401, "Faça login como admin.") });
    const ouvinte = vi.fn();
    window.addEventListener(ADMIN_EXPIRED_EVENT, ouvinte);
    try {
      const erro = await adminFetch("/sessions").catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ApiError);
      expect((erro as ApiError).status).toBe(401);
      expect((erro as ApiError).problem.detail).toBe("Faça login como admin.");
    } finally {
      window.removeEventListener(ADMIN_EXPIRED_EVENT, ouvinte);
    }
    expect(ADMIN_EXPIRED_EVENT).toBe("gb:admin-expirou");
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/auth/refresh"))).toBe(false);
  });

  test("401 do login não dispara gb:admin-expirou", async () => {
    mockApi({ "POST /admin/login": problem(401, "Usuário ou senha inválidos.") });
    const ouvinte = vi.fn();
    window.addEventListener(ADMIN_EXPIRED_EVENT, ouvinte);
    try {
      await expect(adminPost("/login", { usuario: "admin", senha: "x" })).rejects.toBeInstanceOf(ApiError);
    } finally {
      window.removeEventListener(ADMIN_EXPIRED_EVENT, ouvinte);
    }
    expect(ouvinte).not.toHaveBeenCalled();
  });

  test("204 devolve undefined", async () => {
    mockApi({ "DELETE /admin/users/x": { status: 204 } });
    await expect(adminDelete("/users/x")).resolves.toBeUndefined();
  });

  test("POST manda o corpo em JSON", async () => {
    const fetchMock = mockApi({ "POST /admin/packs": { status: 201, body: { nome: "abc" } } });
    await adminPost("/packs", { nome: "abc" });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ nome: "abc" });
  });
});
