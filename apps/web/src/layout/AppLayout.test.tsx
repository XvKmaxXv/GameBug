import { MSG_FORA_DO_AR } from "@gamebug/shared";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { UNAVAILABLE_EVENT, type UnavailableDetail } from "@/api/client";
import { logado, ME_QA, renderComAuth } from "@/catalog/test-utils";
import { NotificationsContext } from "@/realtime/NotificationsProvider";
import { ToastProvider } from "@/realtime/Toaster";
import { mockApi } from "@/test/api";
import { AppLayout } from "./AppLayout";

function montar() {
  mockApi({ "GET /auth/me": { status: 200, body: ME_QA } });
  return renderComAuth(
    <ToastProvider>
      <NotificationsContext.Provider value={{ lista: undefined, marcarLida: vi.fn(), marcarTodas: vi.fn() }}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<button type="button">Ação da página</button>} />
          </Route>
        </Routes>
      </NotificationsContext.Provider>
    </ToastProvider>,
    logado,
  );
}

const partes = () => [
  document.querySelector("body header")!,
  document.querySelector("body main")!,
  document.querySelector("body footer")!,
];

afterEach(() => vi.unstubAllGlobals());

describe("AppLayout", () => {
  test("o aviso de fora do ar deixa cabeçalho, página e rodapé inertes; ao voltar, solta", async () => {
    montar();
    await screen.findByRole("button", { name: "Ação da página" });
    for (const el of partes()) expect(el).not.toHaveAttribute("inert");

    act(() => {
      window.dispatchEvent(
        new CustomEvent<UnavailableDetail>(UNAVAILABLE_EVENT, {
          detail: { motivo: "fora_do_ar", detail: MSG_FORA_DO_AR, retryAfter: 30 },
        }),
      );
    });
    const aviso = await screen.findByRole("alert");
    // O aviso fica fora das partes inertes, para o botão continuar usável.
    for (const el of partes()) expect(el).toHaveAttribute("inert");
    expect(aviso.closest("[inert]")).toBeNull();

    await userEvent.click(within(aviso).getByRole("button", { name: "Tentar de novo" }));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    for (const el of partes()) expect(el).not.toHaveAttribute("inert");
  });
});
