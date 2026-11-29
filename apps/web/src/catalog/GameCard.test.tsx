import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { COVER_ALT, PRICE_TIGHT, STARS_FLOOR } from "@/presentation/ids";
import { GameCard } from "./GameCard";
import { jogo, ligarVariacoes, logado, renderComAuth } from "./test-utils";

afterEach(() => localStorage.clear());

/** O valor do preço (o <span> que pode ser cortado). */
const valor = () => screen.getByTestId("jogos-preco-estrela-de-ferro").querySelector("span")!;

const estrelas = (el: HTMLElement) => ({
  cheias: el.querySelectorAll("[data-estrela='cheia']").length,
  meias: el.querySelectorAll("[data-estrela='meia']").length,
});

describe("GameCard", () => {
  test("mostra nome, link para o detalhe, estrelas 4,5 com meia e o número", () => {
    renderComAuth(<GameCard testIds jogo={jogo()} />, logado);
    const link = screen.getByRole("link", { name: /Estrela de Ferro/ });
    expect(link).toHaveAttribute("href", "/jogos/estrela-de-ferro");
    const nota = screen.getByLabelText("Nota 4,5 de 5");
    expect(estrelas(nota)).toEqual({ cheias: 4, meias: 1 });
    expect(nota).toHaveTextContent("4,5");
  });

  test("com STARS_FLOOR: 4 estrelas sem meia, e o número 4,5 continua", async () => {
    ligarVariacoes(STARS_FLOOR);
    renderComAuth(<GameCard testIds jogo={jogo()} />, logado);
    const nota = screen.getByLabelText("Nota 4,5 de 5");
    await expect.poll(() => estrelas(nota)).toEqual({ cheias: 4, meias: 0 });
    expect(nota).toHaveTextContent("4,5");
  });

  test("sem avaliações mostra 'Sem avaliações'", () => {
    renderComAuth(<GameCard testIds jogo={jogo({ nota: null, total_avaliacoes: 0 })} />);
    expect(screen.getByText("Sem avaliações")).toBeInTheDocument();
  });

  test("preço 120 inteiro; com PRICE_TIGHT, cortado", async () => {
    const { unmount } = renderComAuth(<GameCard testIds jogo={jogo({ preco: 120 })} />, logado);
    expect(valor()).not.toHaveClass("truncate");
    expect(screen.getByTestId("jogos-preco-estrela-de-ferro")).toHaveTextContent("R$ 120,00");
    unmount();
    ligarVariacoes(PRICE_TIGHT);
    renderComAuth(<GameCard testIds jogo={jogo({ preco: 120 })} />, logado);
    await expect.poll(() => valor().className).toMatch(/truncate/);
  });

  test("PRICE_TIGHT só no card da listagem: o da home (sem testIds) não corta", async () => {
    ligarVariacoes(PRICE_TIGHT);
    const { container } = renderComAuth(<GameCard jogo={jogo({ preco: 120 })} />, logado);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector("p span.font-semibold")).not.toHaveClass("truncate");
    expect(container).toHaveTextContent("R$ 120,00");
  });

  test("PRICE_TIGHT não afeta preços abaixo de 100", async () => {
    ligarVariacoes(PRICE_TIGHT);
    renderComAuth(<GameCard testIds jogo={jogo({ preco: 99.9 })} />, logado);
    await new Promise((r) => setTimeout(r, 20));
    expect(valor()).not.toHaveClass("truncate");
  });

  test("capa trocada só para estrela-de-ferro e só com COVER_ALT", async () => {
    ligarVariacoes(COVER_ALT);
    renderComAuth(
      <>
        <GameCard testIds jogo={jogo()} />
        <GameCard testIds jogo={jogo({ id: 8, slug: "labirinto-de-vidro", nome: "Labirinto de Vidro" })} />
      </>,
      logado,
    );
    const estrela = screen.getByRole("img", { name: "Capa de Estrela de Ferro" });
    await expect.poll(() => estrela.getAttribute("data-capa")).toBe("vale-dos-ecos");
    expect(screen.getByRole("img", { name: "Capa de Labirinto de Vidro" })).toHaveAttribute(
      "data-capa",
      "labirinto-de-vidro",
    );
  });

  test("anônimo nunca vê variação, mesmo com flags guardadas", async () => {
    ligarVariacoes(COVER_ALT, PRICE_TIGHT, STARS_FLOOR);
    renderComAuth(<GameCard testIds jogo={jogo({ preco: 120 })} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole("img", { name: "Capa de Estrela de Ferro" })).toHaveAttribute(
      "data-capa",
      "estrela-de-ferro",
    );
    expect(valor()).not.toHaveClass("truncate");
    expect(estrelas(screen.getByLabelText("Nota 4,5 de 5"))).toEqual({ cheias: 4, meias: 1 });
  });

  test("promoção: preço original riscado e o promocional", () => {
    renderComAuth(
      <GameCard testIds jogo={jogo({ preco: 149.9, preco_promocional: 99.9, em_promocao: true })} />,
    );
    const preco = screen.getByTestId("jogos-preco-estrela-de-ferro");
    expect(preco).toHaveTextContent("R$ 99,90");
    expect(within(preco).getByText("R$ 149,90").tagName).toBe("S");
  });

  test("sem testIds (home) não renderiza data-testid", () => {
    const { container } = renderComAuth(<GameCard jogo={jogo()} />);
    expect(container.querySelector("[data-testid]")).toBeNull();
  });
});
