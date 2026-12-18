import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, test } from "vitest";
import { DOC_PAGES } from "@/docs/content";
import { DocsPage } from "./DocsPage";

function Onde() {
  const l = useLocation();
  return <p>endereço {l.pathname}</p>;
}

function renderDocs(path = "/docs") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="docs" element={<DocsPage />} />
        <Route path="docs/:slug" element={<DocsPage />} />
      </Routes>
      <Onde />
    </MemoryRouter>,
  );
}

describe("DocsPage", () => {
  test("Comece aqui: a carta da Bugs S.A. fica no topo do índice e liga as páginas citadas", () => {
    renderDocs("/docs/comece-aqui");
    const links = within(screen.getByRole("navigation")).getAllByRole("link");
    expect(links[0]).toHaveTextContent("Comece aqui: carta da Bugs S.A.");
    expect(links[0]).toHaveAttribute("aria-current", "page");
    const artigo = screen.getByRole("article");
    expect(
      within(artigo).getByRole("heading", { level: 1, name: /Bugs S\.A\. — Contratação de QA/ }),
    ).toBeInTheDocument();
    expect(within(artigo).getAllByRole("link", { name: "/docs/01-autenticacao" })[0]).toHaveAttribute(
      "href",
      "/docs/01-autenticacao",
    );
  });

  test("a introdução tem um endereço só: /docs/<primeira> vai para /docs", () => {
    renderDocs(`/docs/${DOC_PAGES[0]!.slug}`);
    expect(screen.getByText("endereço /docs")).toBeInTheDocument();
  });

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

  test("autenticação: o qa_user entra e a tolerância de 10 s da renovação está escrita", () => {
    const md = DOC_PAGES.find((p) => p.slug === "01-autenticacao")!.markdown;
    expect(md).not.toMatch(/`qa_user` não entram/);
    expect(md).toMatch(/10 segundos/);
    expect(md).not.toMatch(/depois de alguns segundos/);
  });

  test("o índice lista Catálogo", () => {
    renderDocs();
    expect(
      within(screen.getByRole("navigation")).getByRole("link", { name: "Catálogo" }),
    ).toBeInTheDocument();
  });

  test("o guia diz o que cada usuário de tipo cobre e avisa das seeds", () => {
    const md = DOC_PAGES.find((p) => p.slug === "90-guia-de-teste")!.markdown;
    for (const u of ["visual_bug_user", "slow_user", "flaky_user"]) {
      expect(md).toMatch(new RegExp(`\`${u}\`[^\n]*catálogo`));
    }
    expect(md).toContain("Sem login não há bugs");
    expect(md).toContain("versão do catálogo");
  });

  test("o índice lista Carrinho e compra", () => {
    renderDocs();
    expect(
      within(screen.getByRole("navigation")).getByRole("link", { name: "Carrinho e compra" }),
    ).toBeInTheDocument();
  });

  test("o guia cobre o checkout_bug_user, os cartões mágicos e o e-mail único", () => {
    const md = DOC_PAGES.find((p) => p.slug === "90-guia-de-teste")!.markdown;
    expect(md).toContain("checkout_bug_user");
    expect(md).toContain("4000 0000 0000 0002");
    expect(md).toContain("e-mail único");
    expect(md).toContain("biblioteca inicial");
  });

  test("o índice lista Aluguel", () => {
    renderDocs();
    expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Aluguel" })).toBeInTheDocument();
  });

  test("o guia cobre o rental_bug_user, os aluguéis iniciais e o relógio", () => {
    const md = DOC_PAGES.find((p) => p.slug === "90-guia-de-teste")!.markdown;
    expect(md).toContain("rental_bug_user");
    expect(md).toContain("GB-0004");
    expect(md).toContain("aluguel expirado");
    expect(md).toContain("horário de Brasília");
  });

  test("o índice lista Assinatura", () => {
    renderDocs();
    expect(
      within(screen.getByRole("navigation")).getByRole("link", { name: "Assinatura" }),
    ).toBeInTheDocument();
  });

  test("o guia cobre o subscription_bug_user, o cartão 0341 e o relógio da assinatura", () => {
    const md = DOC_PAGES.find((p) => p.slug === "90-guia-de-teste")!.markdown;
    expect(md).toContain("subscription_bug_user");
    expect(md).toContain("4000 0000 0000 0341");
    expect(md).toContain("teste grátis");
  });

  test("o índice lista Área do usuário", () => {
    renderDocs();
    expect(
      within(screen.getByRole("navigation")).getByRole("link", { name: "Área do usuário" }),
    ).toBeInTheDocument();
  });

  test("o guia cobre o profile_bug_user, o histórico e os arquivos do avatar", () => {
    const md = DOC_PAGES.find((p) => p.slug === "90-guia-de-teste")!.markdown;
    expect(md).toContain("profile_bug_user");
    expect(md).toContain("8 adições");
    expect(md).toContain("1 MB");
    expect(md).toContain("74 bugs");
  });
});
