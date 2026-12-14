import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { jogo, renderComAuth } from "@/catalog/test-utils";
import { Carousel } from "./Carousel";

const itens = [1, 2, 3, 4, 5].map((id) => jogo({ id, slug: `destaque-${id}`, nome: `Destaque ${id}` }));
const atual = () => screen.getByRole("group");
/** Avança o relógio falso; cada troca reagenda o próximo timer, então anda de intervalo em intervalo. */
const passar = (ms: number) => {
  for (let resto = ms; resto > 0; resto -= 5000) {
    void act(() => {
      vi.advanceTimersByTime(Math.min(5000, resto));
    });
  }
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("Carousel", () => {
  test("região rotulada, um slide visível por vez", () => {
    renderComAuth(<Carousel itens={itens} />);
    const regiao = screen.getByRole("region", { name: "Destaques" });
    expect(regiao).toHaveAttribute("aria-roledescription", "carrossel");
    expect(screen.getAllByRole("group")).toHaveLength(1);
    expect(atual()).toHaveAttribute("aria-roledescription", "slide");
    expect(atual()).toHaveAccessibleName("1 de 5");
    expect(within(atual()).getByRole("link", { name: /Destaque 1/ })).toHaveAttribute(
      "href",
      "/jogos/destaque-1",
    );
  });

  test("avança sozinho a cada 5 s e dá a volta", () => {
    renderComAuth(<Carousel itens={itens} />);
    passar(4999);
    expect(atual()).toHaveAccessibleName("1 de 5");
    passar(1);
    expect(atual()).toHaveAccessibleName("2 de 5");
    passar(5000 * 4);
    expect(atual()).toHaveAccessibleName("1 de 5");
  });

  test("setas e indicadores", () => {
    renderComAuth(<Carousel itens={itens} />);
    fireEvent.click(screen.getByRole("button", { name: "Destaque anterior" }));
    expect(atual()).toHaveAccessibleName("5 de 5");
    fireEvent.click(screen.getByRole("button", { name: "Próximo destaque" }));
    expect(atual()).toHaveAccessibleName("1 de 5");
    const indicadores = screen.getAllByRole("button", { name: /^Ir para o destaque/ });
    expect(indicadores).toHaveLength(5);
    expect(indicadores[0]).toHaveAttribute("aria-current", "true");
    fireEvent.click(indicadores[3]!);
    expect(atual()).toHaveAccessibleName("4 de 5");
    expect(indicadores[3]).toHaveAttribute("aria-current", "true");
    expect(indicadores[0]).not.toHaveAttribute("aria-current");
  });

  test("clicar reinicia a contagem dos 5 s", () => {
    renderComAuth(<Carousel itens={itens} />);
    passar(4000);
    fireEvent.click(screen.getByRole("button", { name: "Próximo destaque" }));
    passar(4000);
    expect(atual()).toHaveAccessibleName("2 de 5");
    passar(1000);
    expect(atual()).toHaveAccessibleName("3 de 5");
  });

  test("pausa com mouse e foco", () => {
    renderComAuth(<Carousel itens={itens} />);
    const regiao = screen.getByRole("region", { name: "Destaques" });
    fireEvent.mouseEnter(regiao);
    passar(15000);
    expect(atual()).toHaveAccessibleName("1 de 5");
    fireEvent.mouseLeave(regiao);
    passar(5000);
    expect(atual()).toHaveAccessibleName("2 de 5");

    fireEvent.focusIn(screen.getByRole("button", { name: "Próximo destaque" }));
    passar(15000);
    expect(atual()).toHaveAccessibleName("2 de 5");
    fireEvent.focusOut(screen.getByRole("button", { name: "Próximo destaque" }));
    passar(5000);
    expect(atual()).toHaveAccessibleName("3 de 5");
  });

  test("botão Pausar para a troca automática; Retomar volta a trocar", () => {
    renderComAuth(<Carousel itens={itens} />);
    fireEvent.click(screen.getByRole("button", { name: "Pausar os destaques" }));
    passar(15000);
    expect(atual()).toHaveAccessibleName("1 de 5");
    // As setas continuam funcionando com a troca automática parada.
    fireEvent.click(screen.getByRole("button", { name: "Próximo destaque" }));
    passar(15000);
    expect(atual()).toHaveAccessibleName("2 de 5");
    fireEvent.click(screen.getByRole("button", { name: "Retomar os destaques" }));
    passar(5000);
    expect(atual()).toHaveAccessibleName("3 de 5");
  });

  test("com prefers-reduced-motion não troca sozinho, até o usuário pedir", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: q.includes("prefers-reduced-motion: reduce"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      renderComAuth(<Carousel itens={itens} />);
      passar(15000);
      expect(atual()).toHaveAccessibleName("1 de 5");
      fireEvent.click(screen.getByRole("button", { name: "Retomar os destaques" }));
      passar(5000);
      expect(atual()).toHaveAccessibleName("2 de 5");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
