import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem } from "@/test/api";
import { Minigame } from "./Minigame";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function abrir(slug = "noite-sem-lua") {
  window.history.replaceState(null, "", `/player/index.html?jogo=${slug}`);
  return render(<Minigame />);
}

const GAME = { status: 200, body: { id: 5, slug: "noite-sem-lua", nome: "Noite sem Lua" } };

describe("Minigame", () => {
  test("cada clique soma 1 e avisa a página", async () => {
    mockApi({ "GET /games/noite-sem-lua": GAME });
    const post = vi.spyOn(window.parent, "postMessage");
    abrir();
    expect(await screen.findByText("Noite sem Lua", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Noite sem Lua/ })).toBeInTheDocument();
    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole("button", { name: "Clique para pontuar" }));
    expect(screen.getByText("Pontos: 3")).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenLastCalledWith({ tipo: "pontuacao", pontos: 3 }, window.location.origin);
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("pausado não pontua", async () => {
    mockApi({ "GET /games/noite-sem-lua": GAME });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Pausar" }));
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clique para pontuar" }));
    expect(screen.getByText("Pontos: 0")).toBeInTheDocument();
  });

  test("aos 10 pontos vence e desativa", async () => {
    mockApi({ "GET /games/noite-sem-lua": GAME });
    abrir();
    const botao = await screen.findByRole("button", { name: "Clique para pontuar" });
    for (let i = 0; i < 10; i++) await userEvent.click(botao);
    expect(screen.getByText("Você venceu!")).toBeInTheDocument();
    expect(botao).toBeDisabled();
  });

  test("jogo inexistente", async () => {
    mockApi({ "GET /games/x": problem(404, "Jogo não encontrado.") });
    abrir("x");
    expect(await screen.findByText("Jogo não encontrado.")).toBeInTheDocument();
  });
});
