import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { coverRecipe, GameCover } from "./cover";

describe("capas", () => {
  test("mesma receita para o mesmo slug, diferente entre slugs", () => {
    expect(coverRecipe("vale-dos-ecos")).toEqual(coverRecipe("vale-dos-ecos"));
    expect(coverRecipe("vale-dos-ecos")).not.toEqual(coverRecipe("estrela-de-ferro"));
    const r = coverRecipe("pista-neon");
    for (const cor of r.cores) expect(cor).toMatch(/^#[0-9a-f]{6}$/);
    expect(["ondas", "picos", "circulos", "grade"]).toContain(r.forma);
  });

  test("SVG com aria-label, e a galeria varia", () => {
    const { container, rerender } = render(<GameCover slug="vale-dos-ecos" nome="Vale dos Ecos" />);
    expect(screen.getByRole("img", { name: "Capa de Vale dos Ecos" })).toBeInTheDocument();
    const capa = container.innerHTML;
    rerender(<GameCover slug="vale-dos-ecos" nome="Vale dos Ecos" variante={2} />);
    expect(screen.getByRole("img", { name: "Imagem 2 de Vale dos Ecos" })).toBeInTheDocument();
    expect(container.innerHTML).not.toBe(capa);
  });
});
