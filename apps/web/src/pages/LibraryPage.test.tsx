import { cleanup, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi } from "@/test/api";
import { LibraryPage } from "./LibraryPage";

function abrir() {
  return renderComAuth(
    <Routes>
      <Route path="/biblioteca" element={<LibraryPage />} />
    </Routes>,
    logado,
    "/biblioteca",
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LibraryPage", () => {
  test("biblioteca lista e vazia", async () => {
    mockApi({
      "GET /library": {
        status: 200,
        body: {
          comprados: [
            { jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T12:00:00.000Z" },
          ],
          alugados: [],
        },
      },
    });
    abrir();
    const link = await screen.findByRole("link", { name: /Estrela/ });
    expect(link).toHaveAttribute("href", "/jogos/estrela");
    expect(link).toHaveTextContent("Comprado em 10/01/2026");
    expect(screen.getByRole("img", { name: /Estrela/ })).toBeInTheDocument();
    expect(document.querySelector("[data-testid]")).toBeNull();
    cleanup();

    mockApi({
      "GET /library": {
        status: 200,
        body: {
          comprados: [
            { jogo_id: 1, slug: "estrela", nome: "Estrela", comprado_em: "2026-01-10T01:30:00.000Z" },
          ],
          alugados: [],
        },
      },
    });
    abrir();
    expect(await screen.findByRole("link", { name: /Estrela/ })).toHaveTextContent("Comprado em 09/01/2026");
    cleanup();

    mockApi({ "GET /library": { status: 200, body: { comprados: [], alugados: [] } } });
    abrir();
    expect(await screen.findByText("Você ainda não tem jogos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os jogos" })).toHaveAttribute("href", "/jogos");
  });
});
