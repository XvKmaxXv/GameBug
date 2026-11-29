import { screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { COVER_ALT } from "./ids";
import { useVariant } from "./useVariant";

function Mostra() {
  return <p>{useVariant(COVER_ALT) ? "ligada" : "desligada"}</p>;
}

afterEach(() => localStorage.clear());

describe("useVariant", () => {
  test("anônimo com flags guardadas → false", async () => {
    ligarVariacoes(COVER_ALT);
    renderComAuth(<Mostra />, { status: "anonimo" });
    expect(await screen.findByText("desligada")).toBeInTheDocument();
  });

  test("logado com o token certo → true", async () => {
    ligarVariacoes(COVER_ALT);
    renderComAuth(<Mostra />, logado);
    expect(await screen.findByText("ligada")).toBeInTheDocument();
  });

  test("logado sem o token → false", async () => {
    ligarVariacoes();
    renderComAuth(<Mostra />, logado);
    expect(await screen.findByText("desligada")).toBeInTheDocument();
  });
});
