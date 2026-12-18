import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { TEMAS } from "./arte";
import { coverRecipe, GameCover } from "./cover";

// Os 40 jogos do catálogo (apps/api/src/catalog/data/games.ts).
const SLUGS = [
  "cavaleiros-da-aurora",
  "estrela-de-ferro",
  "vale-dos-ecos",
  "rally-das-dunas",
  "cidadela-sombria",
  "copa-das-nuvens",
  "reino-de-quartzo",
  "labirinto-de-vidro",
  "fronteira-carmesim",
  "cronicas-de-ambar",
  "pista-neon",
  "ultimo-farol",
  "imperio-das-areias",
  "quebra-cuca-estelar",
  "tempestade-de-aco",
  "jardim-das-runas",
  "arena-de-gelo",
  "navegantes-do-abismo",
  "colmeia-mecanica",
  "noite-sem-lua",
  "drift-urbano",
  "lenda-do-lobo-branco",
  "torres-de-cristal",
  "eco-do-oceano",
  "cesta-relampago",
  "mascara-de-cinzas",
  "piloto-das-estrelas",
  "senhores-do-vento",
  "pequeno-alquimista",
  "ruinas-do-norte",
  "kart-dos-ventos",
  "casa-dos-espelhos",
  "legiao-das-mares",
  "tenis-galactico",
  "coracao-de-golem",
  "fuga-do-laboratorio",
  "asas-de-papel",
  "sombras-de-ebano",
  "conquista-celeste",
  "turbo-cometa",
];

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

  test("a mesma capa duas vezes na página: cada SVG usa o próprio degradê (ids únicos)", () => {
    // Na home o mesmo jogo aparece no carrossel e numa vitrine; se o primeiro estiver escondido e os ids
    // forem iguais, o navegador pinta o segundo com o degradê do escondido, e a capa fica em branco.
    const { container } = render(
      <>
        <GameCover slug="cavaleiros-da-aurora" nome="Cavaleiros da Aurora" />
        <GameCover slug="cavaleiros-da-aurora" nome="Cavaleiros da Aurora" />
      </>,
    );
    const svgs = [...container.querySelectorAll("svg")];
    const ids = svgs.map((svg) => svg.querySelector("linearGradient")!.id);
    expect(new Set(ids).size).toBe(2);
    svgs.forEach((svg, i) => {
      expect(svg.querySelector("rect")!.getAttribute("fill")).toBe(`url(#${ids[i]})`);
    });
  });

  test("cada jogo do catálogo tem capa ilustrada própria, com as 4 imagens diferentes", () => {
    expect(Object.keys(TEMAS).sort()).toEqual([...SLUGS].sort());
    for (const slug of SLUGS) {
      const htmls = ([0, 1, 2, 3] as const).map((v) => {
        const { container, unmount } = render(<GameCover slug={slug} nome={slug} variante={v} />);
        const svg = container.querySelector("svg");
        expect(svg?.getAttribute("data-capa")).toBe(slug);
        const html = svg?.innerHTML.replace(/id="[^"]+"|url\(#[^)]+\)/g, "") ?? "";
        unmount();
        return html;
      });
      expect(new Set(htmls).size).toBe(4);
    }
  });
});
