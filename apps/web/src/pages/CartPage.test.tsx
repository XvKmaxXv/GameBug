import type { Cart } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { cart } from "@/commerce/test-cart";
import { APPLY_QUIET, DAYS_OPEN, TOTAL_LAZY } from "@/presentation/ids";
import { mockApi, problem, semRespostaUmaVez, sentBody } from "@/test/api";
import { CartPage } from "./CartPage";

const A = { id: 1, slug: "estrela", preco: 100 };
const B = { id: 2, slug: "farol", preco: 80, promo: 60 };

function abrir() {
  return renderComAuth(
    <Routes>
      <Route path="/carrinho" element={<CartPage />} />
    </Routes>,
    logado,
    "/carrinho",
  );
}

/** Valor em reais como o toLocaleString o escreve (com espaço não separável). */
const brl = (v: string) => new RegExp(v.replace("$", "\\$").replace(/ /g, "\\s"));
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Carrinho com um item, em que o POST do cupom só responde depois de `soltar()`. */
function cupomLento() {
  let soltar = () => {};
  let respondidas = 0;
  const segura = new Promise<void>((r) => (soltar = r));
  const fetchMock = mockApi({
    "GET /cart": { status: 200, body: cart([A]) },
    "POST /cart/coupon": { status: 200, body: cart([A]) },
  });
  const base = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => {
    if (url !== "/api/cart/coupon") return base(url, init);
    await segura;
    respondidas++;
    return base(url, init);
  });
  return { soltar: () => soltar(), respondidas: () => respondidas };
}

describe("CartPage", () => {
  test("itens com promoção riscada e totais", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([A, B]) } });
    abrir();
    const item = await screen.findByTestId("carrinho-item-farol");
    expect(item.querySelector("s")).toHaveTextContent(brl("R$ 80,00"));
    expect(within(item).getByText(brl("R$ 60,00"))).toBeInTheDocument();
    expect(within(screen.getByTestId("carrinho-item-estrela")).queryByText(/80/)).toBeNull();
    expect(screen.getByTestId("carrinho-subtotal")).toHaveTextContent(brl("R$ 160,00"));
    expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 160,00"));
    expect(screen.queryByTestId("carrinho-desconto")).toBeNull();
    expect(screen.getByTestId("carrinho-finalizar")).toHaveAttribute("href", "/checkout");
  });

  test("remover atualiza o total", async () => {
    mockApi({
      "GET /cart": { status: 200, body: cart([A, B]) },
      "DELETE /cart/items/1": { status: 200, body: cart([B]) },
    });
    abrir();
    await userEvent.click(await screen.findByTestId("carrinho-remover-estrela"));
    await waitFor(() => expect(screen.queryByTestId("carrinho-item-estrela")).toBeNull());
    expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 60,00"));
  });

  test("cupom aplicado, erro em alert e Remover", async () => {
    const com: Cart = cart([A], {
      cupom: { codigo: "BEMVINDO10", desconto: 10 },
      desconto_cupom: 10,
      total: 90,
    });
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /cart/coupon": (init) =>
        (JSON.parse(init.body as string) as { codigo: string }).codigo === "ruim"
          ? problem(422, "Cupom inválido.")
          : { status: 200, body: com },
      "DELETE /cart/coupon": { status: 200, body: cart([A]) },
    });
    abrir();
    const campo = await screen.findByTestId("carrinho-cupom");
    await userEvent.type(campo, "ruim");
    await userEvent.click(screen.getByTestId("carrinho-cupom-aplicar"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cupom inválido.");
    await userEvent.clear(campo);
    await userEvent.type(campo, "bemvindo10");
    await userEvent.click(screen.getByTestId("carrinho-cupom-aplicar"));
    expect(await screen.findByTestId("carrinho-desconto")).toHaveTextContent(brl("R$ 10,00"));
    expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 90,00"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sentBody(fetchMock, 2)).toEqual({ codigo: "bemvindo10" });
    await userEvent.click(screen.getByRole("button", { name: "Remover cupom" }));
    await waitFor(() => expect(screen.queryByTestId("carrinho-desconto")).toBeNull());
    expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 100,00"));
  });

  test("Aplicando... e botão desativado; com a variação, nada disso", async () => {
    const lento = cupomLento();
    abrir();
    await userEvent.type(await screen.findByTestId("carrinho-cupom"), "x");
    await userEvent.click(screen.getByTestId("carrinho-cupom-aplicar"));
    expect(await screen.findByRole("button", { name: "Aplicando..." })).toBeDisabled();
    lento.soltar();
    await screen.findByRole("button", { name: "Aplicar" });
    cleanup();

    ligarVariacoes(APPLY_QUIET);
    const lento2 = cupomLento();
    abrir();
    await userEvent.type(await screen.findByTestId("carrinho-cupom"), "x");
    await esperar(50); // as flags são lidas de forma assíncrona
    await userEvent.click(screen.getByTestId("carrinho-cupom-aplicar"));
    const aplicar = screen.getByTestId("carrinho-cupom-aplicar");
    expect(aplicar).toHaveTextContent("Aplicar");
    expect(aplicar).toBeEnabled();
    lento2.soltar();
    await waitFor(() => expect(lento2.respondidas()).toBe(1));
    await waitFor(() => expect(screen.getByTestId("carrinho-cupom")).toHaveValue(""));
  });

  test("aviso_cupom aparece", async () => {
    mockApi({
      "GET /cart": {
        status: 200,
        body: cart([A], { aviso_cupom: "O cupom MENOS20 saiu: a base ficou abaixo de R$ 100,00." }),
      },
    });
    abrir();
    expect(await screen.findByTestId("carrinho-aviso")).toHaveTextContent("O cupom MENOS20 saiu");
  });

  test("aviso da resposta de remover fica na tela, sem nova leitura", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A, B]) },
      "DELETE /cart/items/2": { status: 200, body: cart([A], { aviso_cupom: "Cupom removido." }) },
    });
    abrir();
    await userEvent.click(await screen.findByTestId("carrinho-remover-farol"));
    expect(await screen.findByTestId("carrinho-aviso")).toHaveTextContent("Cupom removido.");
    await esperar(50);
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/cart")).toHaveLength(1);
  });

  test("vazio mostra o link para jogos", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([]) } });
    abrir();
    const vazio = await screen.findByTestId("carrinho-vazio");
    expect(vazio).toHaveTextContent("Seu carrinho está vazio");
    expect(within(vazio).getByRole("link", { name: "Ver os jogos" })).toHaveAttribute("href", "/jogos");
    expect(screen.queryByTestId("carrinho-finalizar")).toBeNull();
  });

  describe("aluguel", () => {
    /** Carrinho com um aluguel de `dias` dias de A (preço do período), a partir de `inicio`. */
    const aluguel = (dias: 3 | 7 | 14, inicio: string, ultimo: string, preco: number): Cart => {
      const base = cart([{ ...A, preco }]);
      return {
        ...base,
        itens: [{ ...base.itens[0]!, tipo: "aluguel", dias, inicio, ultimo_dia: ultimo }],
      };
    };
    const hoje = (c: Cart): Cart => ({ ...c, agora: "2026-12-05T15:00:00.000Z" });

    test("item de aluguel com datas, período e início", async () => {
      mockApi({ "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) } });
      abrir();
      const item = await screen.findByTestId("carrinho-item-estrela");
      expect(within(item).getByText("Aluguel")).toBeInTheDocument();
      expect(screen.getByTestId("carrinho-item-estrela-datas")).toHaveTextContent(
        "de 05/12/2026 a 11/12/2026",
      );
      expect(screen.getByTestId("carrinho-item-estrela-periodo")).toHaveValue("7");
      expect(screen.getByTestId("carrinho-item-estrela-inicio")).toHaveValue("05/12/2026");
    });

    test("trocar o período chama PATCH e atualiza o total", async () => {
      const fetchMock = mockApi({
        "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) },
        "PATCH /cart/items/1": { status: 200, body: hoje(aluguel(14, "2026-12-05", "2026-12-18", 30)) },
      });
      abrir();
      await userEvent.selectOptions(await screen.findByTestId("carrinho-item-estrela-periodo"), "14");
      await waitFor(() => expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 30,00")));
      expect(sentBody(fetchMock, 1)).toEqual({ dias: 14 });
      expect(screen.getByTestId("carrinho-item-estrela-datas")).toHaveTextContent("a 18/12/2026");
    });

    test("com TOTAL_LAZY, o total não muda ao trocar o período", async () => {
      ligarVariacoes(TOTAL_LAZY);
      mockApi({
        "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) },
        "PATCH /cart/items/1": { status: 200, body: hoje(aluguel(14, "2026-12-05", "2026-12-18", 30)) },
      });
      abrir();
      await screen.findByTestId("carrinho-item-estrela");
      await esperar(50); // as flags são lidas de forma assíncrona
      await userEvent.selectOptions(screen.getByTestId("carrinho-item-estrela-periodo"), "14");
      await waitFor(() =>
        expect(screen.getByTestId("carrinho-item-estrela-datas")).toHaveTextContent("a 18/12/2026"),
      );
      expect(screen.getByTestId("carrinho-total")).toHaveTextContent(brl("R$ 20,00"));
      expect(screen.getByTestId("carrinho-subtotal")).toHaveTextContent(brl("R$ 20,00"));
    });

    test("início no passado ou além de 30 dias: erro no campo, sem PATCH", async () => {
      const fetchMock = mockApi({
        "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) },
      });
      abrir();
      const campo = await screen.findByTestId("carrinho-item-estrela-inicio");
      await userEvent.clear(campo);
      await userEvent.type(campo, "04122026");
      expect(await screen.findByText("A data de início não pode ser no passado.")).toBeInTheDocument();
      await userEvent.clear(campo);
      await userEvent.type(campo, "05012027");
      expect(await screen.findByText("Escolha um início em até 30 dias.")).toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
    });

    test("com DAYS_OPEN, início no passado vai ao servidor", async () => {
      ligarVariacoes(DAYS_OPEN);
      const fetchMock = mockApi({
        "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) },
        "PATCH /cart/items/1": { status: 200, body: hoje(aluguel(7, "2026-12-04", "2026-12-10", 20)) },
      });
      abrir();
      const campo = await screen.findByTestId("carrinho-item-estrela-inicio");
      await esperar(50);
      await userEvent.clear(campo);
      await userEvent.type(campo, "04122026");
      await waitFor(() => expect(sentBody(fetchMock, 1)).toEqual({ inicio: "2026-12-04" }));
    });

    test("422 do servidor no início: mensagem do campo e campo volta ao valor do carrinho", async () => {
      mockApi({
        "GET /cart": { status: 200, body: hoje(aluguel(7, "2026-12-05", "2026-12-11", 20)) },
        "PATCH /cart/items/1": problem(422, "Dados inválidos.", [
          { campo: "inicio", mensagem: "Escolha um início em até 30 dias." },
        ]),
      });
      abrir();
      const campo = await screen.findByTestId("carrinho-item-estrela-inicio");
      await userEvent.clear(campo);
      await userEvent.type(campo, "10122026");
      expect(await screen.findByText("Escolha um início em até 30 dias.")).toBeInTheDocument();
      expect(screen.queryByText("Os dados enviados são inválidos.")).toBeNull();
      expect(campo).toHaveValue("05/12/2026");
    });

    test("renovação sem campo de início", async () => {
      const base = hoje(aluguel(7, "2026-12-05", "2026-12-14", 20));
      const renovacao: Cart = {
        ...base,
        itens: [{ ...base.itens[0]!, inicio: null, renovacao_de: "r1" }],
      };
      mockApi({ "GET /cart": { status: 200, body: renovacao } });
      abrir();
      expect(await screen.findByTestId("carrinho-item-estrela-datas")).toHaveTextContent(
        "Renovação — até 14/12/2026",
      );
      expect(screen.queryByTestId("carrinho-item-estrela-inicio")).toBeNull();
      expect(screen.getByTestId("carrinho-item-estrela-periodo")).toBeInTheDocument();
    });
  });
  test("remover sem resposta: texto de conexão; Tentar de novo relê o carrinho antes e repete", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A, B]) },
      "DELETE /cart/items/1": { status: 200, body: cart([B]) },
    });
    const ordem = semRespostaUmaVez(fetchMock, "/api/cart/items/1", "DELETE");
    abrir();
    await userEvent.click(await screen.findByTestId("carrinho-remover-estrela"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    const antes = ordem().length;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByTestId("carrinho-item-estrela")).toBeNull());
    const depois = ordem().slice(antes);
    expect(depois.indexOf("GET /api/cart")).toBeGreaterThanOrEqual(0);
    expect(depois.indexOf("GET /api/cart")).toBeLessThan(depois.indexOf("DELETE /api/cart/items/1"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("remover sem resposta que o servidor gravou: relido o carrinho, não remove de novo", async () => {
    let removido = false;
    const fetchMock = mockApi({
      "GET /cart": () => ({ status: 200, body: cart(removido ? [B] : [A, B]) }),
      "DELETE /cart/items/1": { status: 200, body: cart([B]) },
    });
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/cart/items/1" && !removido) {
        removido = true;
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir();
    await userEvent.click(await screen.findByTestId("carrinho-remover-estrela"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    await waitFor(() => expect(screen.queryByTestId("carrinho-item-estrela")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(
      fetchMock.mock.calls.filter(([u, i]) => u === "/api/cart/items/1" && i?.method === "DELETE"),
    ).toHaveLength(1);
  });
});
