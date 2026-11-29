import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jogo, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem } from "@/test/api";
import { HomePage } from "./HomePage";

const destaques = [1, 2, 3, 4, 5].map((id) => jogo({ id, slug: `destaque-${id}`, nome: `Destaque ${id}` }));
const promocoes = [11, 12].map((id) =>
  jogo({ id, slug: `promo-${id}`, nome: `Promo ${id}`, em_promocao: true, preco_promocional: 49.9 }),
);
const melhores = [21, 22, 23, 24, 25, 26].map((id) =>
  jogo({ id, slug: `melhor-${id}`, nome: `Melhor ${id}` }),
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HomePage", () => {
  test("três seções com os dados de /api/home", async () => {
    mockApi({
      "GET /home": { status: 200, body: { destaques, em_promocao: promocoes, mais_bem_avaliados: melhores } },
    });
    renderComAuth(<HomePage />);
    const carrossel = await screen.findByRole("region", { name: "Destaques" });
    expect(within(carrossel).getByRole("group")).toHaveAccessibleName("1 de 5");
    const promo = screen.getByRole("region", { name: "Em promoção" });
    expect(within(promo).getAllByRole("article")).toHaveLength(2);
    expect(within(promo).getByRole("heading", { name: "Promo 11" })).toBeInTheDocument();
    const melhoresSecao = screen.getByRole("region", { name: "Mais bem avaliados" });
    expect(within(melhoresSecao).getAllByRole("article")).toHaveLength(6);
    expect(screen.queryByText("Em construção")).toBeNull();
  });

  test("link Ver todos os jogos", async () => {
    mockApi({
      "GET /home": { status: 200, body: { destaques, em_promocao: [], mais_bem_avaliados: melhores } },
    });
    renderComAuth(<HomePage />);
    expect((await screen.findAllByRole("link", { name: "Ver todos os jogos" }))[0]).toHaveAttribute(
      "href",
      "/jogos",
    );
    expect(screen.getByText("Nenhum jogo em promoção agora.")).toBeInTheDocument();
  });

  test("erro: mensagem e Tentar novamente", async () => {
    let chamadas = 0;
    mockApi({
      "GET /home": () =>
        ++chamadas === 1
          ? problem(503, "Serviço indisponível.")
          : { status: 200, body: { destaques, em_promocao: promocoes, mais_bem_avaliados: melhores } },
    });
    renderComAuth(<HomePage />);
    await userEvent.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "Destaques" })).toBeInTheDocument());
  });

  test("tela sem data-testid", async () => {
    mockApi({
      "GET /home": { status: 200, body: { destaques, em_promocao: promocoes, mais_bem_avaliados: melhores } },
    });
    const { container } = renderComAuth(<HomePage />);
    await screen.findByRole("region", { name: "Destaques" });
    expect(container.querySelector("[data-testid]")).toBeNull();
  });
});
