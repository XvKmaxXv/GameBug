import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { definePlayerCard, PLAYER_CARD_TAG, type PlayerCardElement } from "./player-card-element";

function criar(attrs: Record<string, string> = {}): PlayerCardElement {
  const el = document.createElement(PLAYER_CARD_TAG) as PlayerCardElement;
  const padrao = {
    nome: "Fulana",
    iniciais: "F",
    avatar: "",
    "membro-desde": "10/01/2026",
    biblioteca: "4",
    "lista-desejos": "2",
    pedidos: "3",
    "perfil-publico": "false",
    estado: "",
  };
  for (const [k, v] of Object.entries({ ...padrao, ...attrs })) el.setAttribute(k, v);
  document.body.appendChild(el);
  return el;
}

beforeAll(() => definePlayerCard());
afterEach(() => {
  document.body.innerHTML = "";
});

describe("gb-cartao-jogador", () => {
  test("a sombra é aberta e define o elemento uma vez só", () => {
    definePlayerCard();
    const el = criar();
    expect(el.shadowRoot).not.toBeNull();
    expect(el.shadowRoot?.mode).toBe("open");
    expect(el.shadowRoot?.querySelector("style")).not.toBeNull();
  });

  test("os textos ficam dentro da sombra e não no light DOM", () => {
    const el = criar();
    expect(el.textContent).toBe("");
    const texto = el.shadowRoot?.textContent ?? "";
    expect(texto).toContain("Fulana");
    expect(texto).toContain("Membro desde 10/01/2026");
    expect(texto).toContain("Jogos na biblioteca");
    expect(texto).toContain("Lista de desejos");
    expect(texto).toContain("Pedidos");
    expect(texto).toContain("Perfil público");
  });

  test("mostra as iniciais sem foto e a foto com avatar", () => {
    const el = criar();
    expect(el.shadowRoot?.querySelector("img")).toBeNull();
    expect(el.shadowRoot?.textContent).toContain("F");
    el.setAttribute("avatar", "/api/profile/avatar?v=1");
    expect(el.shadowRoot?.querySelector("img")?.getAttribute("src")).toBe("/api/profile/avatar?v=1");
  });

  test("clicar no switch dispara gb-alterar sem mudar o próprio estado", () => {
    const el = criar();
    const ouvinte = vi.fn<(detalhe: unknown) => void>();
    el.addEventListener("gb-alterar", (e) => {
      ouvinte((e as CustomEvent<unknown>).detail);
    });
    const sw = el.shadowRoot?.querySelector<HTMLElement>('[role="switch"]');
    expect(sw?.getAttribute("aria-checked")).toBe("false");
    sw?.click();
    expect(ouvinte).toHaveBeenCalledWith({ perfil_publico: true });
    expect(sw?.getAttribute("aria-checked")).toBe("false");
  });

  test("o evento atravessa a sombra (composed, bubbles)", () => {
    const el = criar({ "perfil-publico": "true" });
    const ouvinte = vi.fn<(detalhe: unknown) => void>();
    document.body.addEventListener("gb-alterar", (e) => {
      ouvinte((e as CustomEvent<unknown>).detail);
    });
    el.shadowRoot?.querySelector<HTMLElement>('[role="switch"]')?.click();
    expect(ouvinte).toHaveBeenCalledWith({ perfil_publico: false });
  });

  test("perfil-publico atualiza aria-checked e o switch tem rótulo", () => {
    const el = criar();
    const sw = el.shadowRoot?.querySelector<HTMLElement>('[role="switch"]');
    el.setAttribute("perfil-publico", "true");
    expect(sw?.getAttribute("aria-checked")).toBe("true");
    const rotulo = el.shadowRoot?.getElementById(sw?.getAttribute("aria-labelledby") ?? "");
    expect(rotulo?.textContent).toBe("Perfil público");
  });

  test("estado mostra Salvo e o erro em role=status", () => {
    const el = criar();
    const status = el.shadowRoot?.querySelector('[role="status"]');
    expect(status?.textContent).toBe("");
    el.setAttribute("estado", "salvo");
    expect(status?.textContent).toBe("Salvo");
    el.setAttribute("estado", "erro");
    expect(status?.textContent).toBe("Não foi possível salvar.");
  });

  test("não tem data-testid na sombra", () => {
    const el = criar();
    expect(el.shadowRoot?.querySelector("[data-testid]")).toBeNull();
  });
});
