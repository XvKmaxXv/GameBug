import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, test } from "vitest";
import { DocsPage } from "./DocsPage";

function renderDocs(path = "/docs") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="docs" element={<DocsPage />} />
        <Route path="docs/:slug" element={<DocsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("DocsPage", () => {
  test("o índice lista as páginas da Etapa 1", () => {
    renderDocs();
    const indice = screen.getByRole("navigation");
    for (const titulo of [
      "Autenticação",
      "Cadastro e recuperação de senha",
      "Caixa de e-mail",
      "Guia de teste",
    ]) {
      expect(within(indice).getByRole("link", { name: titulo })).toBeInTheDocument();
    }
  });

  test("o guia de teste lista o auth_bug_user e o domínio de contas com bugs", () => {
    renderDocs("/docs/90-guia-de-teste");
    const artigo = screen.getByRole("article");
    expect(artigo).toHaveTextContent("auth_bug_user");
    expect(artigo).toHaveTextContent("@auth-bug.test");
    expect(artigo).toHaveTextContent("gamebug123");
  });
});
