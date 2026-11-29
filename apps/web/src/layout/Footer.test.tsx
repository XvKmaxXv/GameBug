import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Footer } from "./Footer";

test("rodapé mostra o aviso de treino", () => {
  render(<Footer />);
  expect(screen.getByRole("contentinfo")).toHaveTextContent(
    "Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais.",
  );
});
