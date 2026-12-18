import { MSG_FORA_DO_AR, MSG_PAGAMENTO_FORA, type Cart } from "@gamebug/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { cart } from "@/commerce/test-cart";
import { WISHLIST_KEY } from "@/wishlist/api";
import { IncidentOverlay } from "@/incidents/IncidentOverlay";
import { ERRORS_PLAIN, EXPIRY_LOOSE, PAY_OPEN } from "@/presentation/ids";
import { ToastProvider, Toaster } from "@/realtime/Toaster";
import { mockApi, problem, sentBody } from "@/test/api";
import { CheckoutPage } from "./CheckoutPage";

const A = { id: 1, slug: "estrela", preco: 100 };
const B = { id: 2, slug: "farol", preco: 25 };

function Pedido() {
  const { pathname, state } = useLocation();
  return (
    <p>
      pedido {pathname} {JSON.stringify(state)}
    </p>
  );
}

let cliente: QueryClient | null = null;

/** Guarda o QueryClient da tela para conferir o cache. */
function Sonda() {
  cliente = useQueryClient();
  return null;
}

/** Tudo o que o cache do react-query e o localStorage guardam, num texto só. */
function guardado(): string {
  const cache = cliente!
    .getQueryCache()
    .getAll()
    .map((q) => [q.queryKey, q.state.data]);
  const local = Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]);
  return JSON.stringify([cache, local]);
}

function abrir() {
  return renderComAuth(
    <>
      <Sonda />
      <Routes>
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/carrinho" element={<p>tela do carrinho</p>} />
        <Route path="/pedidos/:id" element={<Pedido />} />
      </Routes>
    </>,
    logado,
    "/checkout",
  );
}

/** O checkout dentro do aviso de indisponibilidade, como no layout do site. */
function abrirNoLayout() {
  return renderComAuth(
    <ToastProvider>
      <IncidentOverlay>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/pedidos/:id" element={<Pedido />} />
        </Routes>
      </IncidentOverlay>
      <Toaster />
    </ToastProvider>,
    logado,
    "/checkout",
  );
}

const indisponivel = (motivo: "fora_do_ar" | "pagamento_fora", detail: string) => ({
  status: 503,
  body: { type: "about:blank", title: "Serviço indisponível", status: 503, detail, motivo },
});

const brl = (v: string) => new RegExp(v.replace("$", "\\$").replace(/ /g, "\\s"));
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const campo = (nome: string) => screen.getByLabelText(nome);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Cola o texto no campo (mais rápido que digitar; a máscara vale também para o colado). */
async function colar(el: HTMLElement, texto: string) {
  await userEvent.click(el);
  await userEvent.paste(texto);
}

async function preencherComprador() {
  await colar(await screen.findByLabelText("Nome completo"), "Ana Souza");
  await colar(campo("CPF"), "52998224725");
  await colar(campo("E-mail"), "ana@exemplo.test");
}

async function preencherCartao(validade = "1230", numero = "4111111111111111", cvv = "123") {
  await colar(campo("Número do cartão"), numero);
  await colar(campo("Nome impresso no cartão"), "ANA SOUZA");
  await colar(campo("Validade (MM/AA)"), validade);
  await colar(campo("CVV"), cvv);
}

const chamadasCheckout = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([u]) => u === "/api/checkout");
const chave = (init: RequestInit | undefined) =>
  (init?.headers as Record<string, string> | undefined)?.["Idempotency-Key"];

/** Checkout cuja resposta só sai depois de `soltar()`; as respostas seguem a lista. */
function checkoutSegurado(respostas: { status: number; body?: unknown }[], carrinho: Cart = cart([A])) {
  let soltar = () => {};
  const segura = new Promise<void>((r) => (soltar = r));
  let n = 0;
  const fetchMock = mockApi({
    "GET /cart": { status: 200, body: carrinho },
    "POST /auth/refresh": { status: 204 },
    "POST /checkout": () => respostas[Math.min(n++, respostas.length - 1)]!,
  });
  const base = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => {
    if (url === "/api/checkout") await segura;
    return base(url, init);
  });
  return { fetchMock, soltar: () => soltar() };
}

describe("CheckoutPage", () => {
  test("resumo, aviso e campos", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([A, B]) } });
    abrir();
    const resumo = await screen.findByRole("region", { name: "Resumo do pedido" });
    expect(within(resumo).getByText("Jogo estrela")).toBeInTheDocument();
    expect(within(resumo).getAllByText(brl("R$ 125,00")).length).toBeGreaterThan(0);
    expect(screen.getByText("Ambiente de treino: use só dados fictícios.")).toBeInTheDocument();
    const comprador = screen.getByRole("group", { name: "Dados do comprador" });
    expect(within(comprador).getByLabelText("Nome completo")).toBeInTheDocument();
    const forma = screen.getByRole("radiogroup", { name: "Forma de pagamento" });
    expect(within(forma).getByRole("radio", { name: "Cartão de crédito" })).toBeChecked();
    expect(within(forma).getByRole("radio", { name: "Pix" })).not.toBeChecked();
    expect(document.querySelector("[data-testid]")).toBeNull();
  });

  test("carrinho vazio volta ao carrinho", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([]) } });
    abrir();
    expect(await screen.findByText("tela do carrinho")).toBeInTheDocument();
  });

  test("máscaras ao digitar", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([A]) } });
    abrir();
    await userEvent.type(await screen.findByLabelText("CPF"), "52998224725");
    await userEvent.type(campo("Número do cartão"), "4111111111111111");
    await userEvent.type(campo("Validade (MM/AA)"), "1230");
    expect(campo("CPF")).toHaveValue("529.982.247-25");
    expect(campo("Número do cartão")).toHaveValue("4111 1111 1111 1111");
    expect(campo("Validade (MM/AA)")).toHaveValue("12/30");
    await colar(campo("Validade (MM/AA)"), "0");
    expect(campo("Validade (MM/AA)")).toHaveValue("12/30");
    await userEvent.clear(campo("CPF"));
    await colar(campo("CPF"), "529.982.247-25");
    expect(campo("CPF")).toHaveValue("529.982.247-25");
  });

  test("campos vazios: erros ligados aos campos e foco no primeiro", async () => {
    const fetchMock = mockApi({ "GET /cart": { status: 200, body: cart([A]) } });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Pagar" }));
    const nome = campo("Nome completo");
    await waitFor(() => expect(nome).toHaveAttribute("aria-invalid", "true"));
    expect(nome).toHaveAccessibleDescription("O nome precisa ter pelo menos 3 caracteres.");
    expect(campo("CPF")).toHaveAccessibleDescription("CPF inválido.");
    expect(campo("E-mail")).toHaveAccessibleDescription("E-mail inválido.");
    expect(campo("Número do cartão")).toHaveAccessibleDescription("Número de cartão inválido.");
    expect(campo("Validade (MM/AA)")).toHaveAttribute("aria-invalid", "true");
    expect(campo("CVV")).toHaveAttribute("aria-invalid", "true");
    expect(nome).toHaveFocus();
    expect(chamadasCheckout(fetchMock)).toHaveLength(0);
  });

  test("com ERRORS_PLAIN: erros sem aria e sem foco", async () => {
    ligarVariacoes(ERRORS_PLAIN);
    mockApi({ "GET /cart": { status: 200, body: cart([A]) } });
    abrir();
    const pagar = await screen.findByRole("button", { name: "Pagar" });
    await esperar(50); // as flags são lidas de forma assíncrona
    await userEvent.click(pagar);
    expect(await screen.findByText("CPF inválido.")).toBeInTheDocument();
    expect(screen.getByText("O nome precisa ter pelo menos 3 caracteres.")).toBeInTheDocument();
    for (const rotulo of ["Nome completo", "CPF", "E-mail", "Número do cartão", "Validade (MM/AA)", "CVV"]) {
      expect(campo(rotulo)).not.toHaveAttribute("aria-invalid");
      expect(campo(rotulo)).not.toHaveAttribute("aria-describedby");
    }
    expect(campo("Nome completo")).not.toHaveFocus();
    expect(pagar).toHaveFocus();
  });

  test("validade vencida acusada; com EXPIRY_LOOSE, não", async () => {
    let fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p1", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao("1225");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByText("Cartão vencido.")).toBeInTheDocument();
    expect(campo("Validade (MM/AA)")).toHaveAccessibleDescription("Cartão vencido.");
    expect(chamadasCheckout(fetchMock)).toHaveLength(0);
    cleanup();

    // O mês atual do relógio da sessão (01/26) ainda vale.
    fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p1", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao("0126");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/p1/);
    cleanup();

    ligarVariacoes(EXPIRY_LOOSE);
    fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p2", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao("1225");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/p2/);
    expect(screen.queryByText("Cartão vencido.")).toBeNull();
    const i = fetchMock.mock.calls.findIndex(([u]) => u === "/api/checkout");
    expect(sentBody(fetchMock, i)).toMatchObject({ pagamento: { validade: "12/25" } });
  });

  test("parcelas respeitam o mínimo de R$ 10,00", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([A]) } });
    abrir();
    const parcelas = await screen.findByLabelText("Parcelas");
    const textos = within(parcelas)
      .getAllByRole("option")
      .map((o) => o.textContent?.replace(/\s/g, " "));
    expect(textos).toEqual([
      "1x de R$ 100,00 sem juros",
      "2x de R$ 50,00 sem juros",
      "3x de R$ 33,33 sem juros (1ª de R$ 33,34)",
      "4x de R$ 25,00 sem juros",
      "5x de R$ 20,00 sem juros",
      "6x de R$ 16,66 sem juros (1ª de R$ 16,70)",
    ]);
    cleanup();

    mockApi({ "GET /cart": { status: 200, body: cart([B]) } });
    abrir();
    const poucas = await screen.findByLabelText("Parcelas");
    expect(
      within(poucas)
        .getAllByRole("option")
        .map((o) => o.textContent?.replace(/\s/g, " ")),
    ).toEqual(["1x de R$ 25,00 sem juros", "2x de R$ 12,50 sem juros"]);
  });

  test("Pagar desativa e manda a mesma chave; clique duplo envia uma vez", async () => {
    // A 1ª resposta é 401: o site renova o token e repete o envio com a mesma chave.
    const { fetchMock, soltar } = checkoutSegurado([
      problem(401, "Sessão expirada."),
      { status: 201, body: { id: "p9", status: "pago" } },
    ]);
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.selectOptions(campo("Parcelas"), "3");
    await userEvent.dblClick(screen.getByRole("button", { name: "Pagar" }));
    // Dois envios antes de a tela redesenhar: só o primeiro sai.
    const botao = screen.getByRole("button", { name: /Pagar|Processando/ });
    act(() => {
      fireEvent.submit(botao);
      fireEvent.submit(botao);
    });
    const processando = await screen.findByRole("button", { name: "Processando..." });
    expect(processando).toBeDisabled();
    await esperar(50);
    expect(chamadasCheckout(fetchMock)).toHaveLength(1);
    soltar();
    expect(await screen.findByText(/pedido \/pedidos\/p9/)).toHaveTextContent('{"concluido":true}');
    const envios = chamadasCheckout(fetchMock);
    expect(envios).toHaveLength(2);
    expect(chave(envios[0]![1])).toMatch(/^[0-9a-f-]{36}$/);
    expect(chave(envios[1]![1])).toBe(chave(envios[0]![1]));
    expect(JSON.parse(envios[1]![1]!.body as string)).toEqual({
      comprador: { nome: "Ana Souza", cpf: "529.982.247-25", email: "ana@exemplo.test" },
      pagamento: {
        tipo: "cartao",
        numero: "4111 1111 1111 1111",
        nome: "ANA SOUZA",
        validade: "12/30",
        cvv: "123",
        parcelas: 3,
      },
      total_esperado: 100,
    });
  });

  test("com PAY_OPEN, clique duplo envia duas vezes com chaves diferentes", async () => {
    ligarVariacoes(PAY_OPEN);
    const { fetchMock, soltar } = checkoutSegurado([{ status: 201, body: { id: "p9", status: "pago" } }]);
    abrir();
    await preencherComprador();
    await preencherCartao();
    await esperar(50);
    const pagar = screen.getByRole("button", { name: /Pagar|Processando/ });
    await userEvent.dblClick(pagar);
    await waitFor(() => expect(chamadasCheckout(fetchMock)).toHaveLength(2));
    expect(pagar).toBeEnabled();
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(um![1])).not.toBe(chave(dois![1]));
    soltar();
    await screen.findByText(/pedido \/pedidos\/p9/);
  });

  test("402 mostra a mensagem", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": problem(402, "Pagamento recusado pelo emissor."),
    });
    abrir();
    await preencherComprador();
    await preencherCartao("1230", "4000000000000002");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Pagamento recusado pelo emissor.");
    expect(campo("Nome completo")).toHaveValue("Ana Souza");
    expect(campo("Número do cartão")).toHaveValue("4000 0000 0000 0002");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await waitFor(() => expect(chamadasCheckout(fetchMock)).toHaveLength(2));
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(dois![1])).not.toBe(chave(um![1]));
  });

  test("409 atualiza o resumo", async () => {
    const novo = cart([{ ...A, preco: 120 }]);
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": {
        status: 409,
        body: {
          type: "about:blank",
          title: "Conflito",
          status: 409,
          detail: "Os preços mudaram. Confira o novo total.",
          carrinho: novo,
        },
      },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Os preços mudaram. Confira o novo total.");
    const resumo = screen.getByRole("region", { name: "Resumo do pedido" });
    await waitFor(() => expect(within(resumo).getAllByText(brl("R$ 120,00")).length).toBeGreaterThan(0));
    expect(within(resumo).queryByText(brl("R$ 100,00"))).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await waitFor(() => expect(chamadasCheckout(fetchMock)).toHaveLength(2));
    const ultima = fetchMock.mock.calls.findLastIndex(([u]) => u === "/api/checkout");
    expect(sentBody(fetchMock, ultima)).toMatchObject({ total_esperado: 120 });
  });

  /** Carrinho com um aluguel de 7 dias de A. */
  const comAluguel = (inicio: string, ultimo: string): Cart => {
    const base = cart([{ ...A, preco: 20 }]);
    return { ...base, itens: [{ ...base.itens[0]!, tipo: "aluguel", dias: 7, inicio, ultimo_dia: ultimo }] };
  };

  test("resumo mostra o aluguel", async () => {
    mockApi({ "GET /cart": { status: 200, body: comAluguel("2026-12-05", "2026-12-11") } });
    abrir();
    const resumo = await screen.findByRole("region", { name: "Resumo do pedido" });
    expect(within(resumo).getByText("Aluguel — 7 dias, de 05/12/2026 a 11/12/2026")).toBeInTheDocument();
  });

  test("409 de início passado atualiza o resumo e avisa", async () => {
    mockApi({
      "GET /cart": { status: 200, body: comAluguel("2026-12-05", "2026-12-11") },
      "POST /checkout": {
        status: 409,
        body: {
          type: "about:blank",
          title: "Conflito",
          status: 409,
          detail: "A data de início de um aluguel já passou. Escolha outra.",
          // O relógio andou: o início do aluguel ficou para trás.
          carrinho: { ...comAluguel("2026-12-06", "2026-12-12"), agora: "2026-12-07T12:00:00.000Z" },
        },
      },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("A data de início de um aluguel já passou. Escolha outra.");
    expect(within(alerta).getByRole("link", { name: "Ver carrinho" })).toHaveAttribute("href", "/carrinho");
    const resumo = screen.getByRole("region", { name: "Resumo do pedido" });
    await waitFor(() =>
      expect(within(resumo).getByText("Aluguel — 7 dias, de 06/12/2026 a 12/12/2026")).toBeInTheDocument(),
    );
  });

  test("o link Ver carrinho vem do carrinho devolvido, e não do texto do 409", async () => {
    mockApi({
      "GET /cart": { status: 200, body: comAluguel("2026-12-05", "2026-12-11") },
      "POST /checkout": {
        status: 409,
        body: {
          type: "about:blank",
          title: "Conflito",
          status: 409,
          detail: "Outro texto qualquer.",
          carrinho: { ...comAluguel("2026-12-05", "2026-12-11"), agora: "2026-12-06T02:59:00.000Z" },
        },
      },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    const alerta = await screen.findByRole("alert");
    // 02:59 UTC do dia 6 ainda é dia 5 em Brasília: o início não passou.
    expect(within(alerta).queryByRole("link", { name: "Ver carrinho" })).toBeNull();
  });

  test("409 com aluguel de início passado mostra Ver carrinho mesmo com outro texto", async () => {
    mockApi({
      "GET /cart": { status: 200, body: comAluguel("2026-12-05", "2026-12-11") },
      "POST /checkout": {
        status: 409,
        body: {
          type: "about:blank",
          title: "Conflito",
          status: 409,
          detail: "Outro texto qualquer.",
          carrinho: { ...comAluguel("2026-12-05", "2026-12-11"), agora: "2026-12-06T03:00:00.000Z" },
        },
      },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByRole("link", { name: "Ver carrinho" })).toHaveAttribute("href", "/carrinho");
  });

  test("422 do servidor vai para o campo", async () => {
    mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": problem(422, "Dados inválidos.", [
        { campo: "pagamento.validade", mensagem: "Cartão vencido." },
      ]),
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await waitFor(() => expect(campo("Validade (MM/AA)")).toHaveAccessibleDescription("Cartão vencido."));
    expect(campo("Validade (MM/AA)")).toHaveFocus();
  });

  test("falha de rede: a nova tentativa manda a mesma chave", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p5", status: "pago" } },
    });
    const base = fetchMock.getMockImplementation()!;
    let falhou = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/checkout" && !falhou) {
        falhou = true;
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/p5/);
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(um![1])).toMatch(/^[0-9a-f-]{36}$/);
    expect(chave(dois![1])).toBe(chave(um![1]));
  });

  test("502 do proxy: o pedido pode ter sido gravado, a nova tentativa manda a mesma chave", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": problem(502, "Bad Gateway"),
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await waitFor(() => expect(chamadasCheckout(fetchMock)).toHaveLength(2));
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(dois![1])).toBe(chave(um![1]));
  });

  test("sem crypto.randomUUID (fora de contexto seguro): a chave sai igual, em uuid v4", async () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p6", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/p6/);
    expect(chave(chamadasCheckout(fetchMock)[0]![1])).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  test("dados do cartão não ficam no cache nem no localStorage", async () => {
    mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": (init) =>
        (JSON.parse(init.body as string) as { pagamento: { numero: string } }).pagamento.numero.endsWith(
          "0002",
        )
          ? problem(402, "Pagamento recusado pelo emissor.")
          : { status: 201, body: { id: "p6", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao("1230", "4000000000000002", "987");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByRole("alert");
    for (const s of ["4000000000000002", "4000 0000 0000 0002", "987"]) expect(guardado()).not.toContain(s);
    await userEvent.clear(campo("Número do cartão"));
    await colar(campo("Número do cartão"), "4111111111111111");
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/p6/);
    for (const s of ["4111111111111111", "4111 1111 1111 1111", "987"]) expect(guardado()).not.toContain(s);
  });

  test("CVV aceita só 3 dígitos", async () => {
    mockApi({ "GET /cart": { status: 200, body: cart([A]) } });
    abrir();
    const cvv = await screen.findByLabelText("CVV");
    expect(cvv).toHaveAttribute("maxLength", "3");
    expect(cvv).toHaveAttribute("inputMode", "numeric");
    await userEvent.type(cvv, "1a2b");
    expect(cvv).toHaveValue("12");
    await colar(cvv, "3456");
    expect(cvv).toHaveValue("123");
  });

  test("Pix envia sem dados de cartão e navega ao pedido", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "px1", status: "aguardando_pagamento" } },
    });
    abrir();
    await preencherComprador();
    await userEvent.click(screen.getByRole("radio", { name: "Pix" }));
    expect(screen.queryByLabelText("Número do cartão")).toBeNull();
    expect(screen.queryByLabelText("Parcelas")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByText(/pedido \/pedidos\/px1/)).toHaveTextContent('{"concluido":false}');
    const i = fetchMock.mock.calls.findIndex(([u]) => u === "/api/checkout");
    expect(sentBody(fetchMock, i)).toEqual({
      comprador: { nome: "Ana Souza", cpf: "529.982.247-25", email: "ana@exemplo.test" },
      pagamento: { tipo: "pix" },
      total_esperado: 100,
    });
  });

  test("depois de pagar, a lista de desejos do cache é invalidada", async () => {
    mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "px1", status: "aguardando_pagamento" } },
    });
    abrir();
    cliente!.setQueryData(WISHLIST_KEY, []);
    expect(cliente!.getQueryState(WISHLIST_KEY)?.isInvalidated).toBe(false);
    await preencherComprador();
    await userEvent.click(screen.getByRole("radio", { name: "Pix" }));
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await screen.findByText(/pedido \/pedidos\/px1/);
    await waitFor(() => expect(cliente!.getQueryState(WISHLIST_KEY)?.isInvalidated).toBe(true));
  });
  test("503 de pagamento fora: alerta com a mensagem, campos preenchidos e Tentar de novo com a mesma chave", async () => {
    let n = 0;
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": () =>
        n++ === 0
          ? indisponivel("pagamento_fora", MSG_PAGAMENTO_FORA)
          : { status: 201, body: { id: "p9", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_PAGAMENTO_FORA);
    expect(campo("Nome completo")).toHaveValue("Ana Souza");
    expect(campo("Número do cartão")).toHaveValue("4111 1111 1111 1111");
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await screen.findByText(/pedido \/pedidos\/p9/);
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(dois![1])).toBe(chave(um![1]));
    expect(sentBody(fetchMock, fetchMock.mock.calls.indexOf(dois!))).toEqual(
      sentBody(fetchMock, fetchMock.mock.calls.indexOf(um!)),
    );
  });

  test("Tentar de novo fica inativo durante o envio: dois cliques mandam um pedido só", async () => {
    let n = 0;
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": () =>
        n++ === 0
          ? indisponivel("pagamento_fora", MSG_PAGAMENTO_FORA)
          : { status: 201, body: { id: "p9", status: "pago" } },
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    const repetir = await screen.findByRole("button", { name: "Tentar de novo" });
    fireEvent.click(repetir);
    expect(repetir).toBeDisabled();
    fireEvent.click(repetir);
    await screen.findByText(/pedido \/pedidos\/p9/);
    expect(chamadasCheckout(fetchMock)).toHaveLength(2);
  });

  test("sem resposta do servidor: o texto de conexão e Tentar de novo com a mesma chave", async () => {
    const fetchMock = mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": { status: 201, body: { id: "p6", status: "pago" } },
    });
    const base = fetchMock.getMockImplementation()!;
    let falhou = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/checkout" && !falhou) {
        falhou = true;
        throw new TypeError("Failed to fetch");
      }
      return base(url, init);
    });
    abrir();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await screen.findByText(/pedido \/pedidos\/p6/);
    const [um, dois] = chamadasCheckout(fetchMock);
    expect(chave(dois![1])).toBe(chave(um![1]));
  });

  test("site fora do ar no meio do checkout: o aviso cobre a tela e, na volta, os campos continuam preenchidos", async () => {
    mockApi({
      "GET /cart": { status: 200, body: cart([A]) },
      "POST /checkout": indisponivel("fora_do_ar", MSG_FORA_DO_AR),
      "GET /auth/me": { status: 200, body: {} },
    });
    abrirNoLayout();
    await preencherComprador();
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Pagar" }));
    const cobertura = (await screen.findByText("O GameBug está fora do ar")).closest(
      "[role=alert]",
    ) as HTMLElement;
    expect(cobertura).toHaveTextContent(MSG_FORA_DO_AR);
    await userEvent.click(within(cobertura).getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Conexão restabelecida.")).toBeInTheDocument();
    expect(screen.queryByText("O GameBug está fora do ar")).toBeNull();
    expect(campo("Nome completo")).toHaveValue("Ana Souza");
    expect(campo("CPF")).toHaveValue("529.982.247-25");
    expect(campo("Número do cartão")).toHaveValue("4111 1111 1111 1111");
    expect(campo("CVV")).toHaveValue("123");
  });

  test("Pagar sem resposta por 5 s mostra a dica de lentidão", async () => {
    const { soltar } = checkoutSegurado([{ status: 201, body: { id: "p7", status: "pago" } }]);
    abrir();
    await preencherComprador();
    await preencherCartao();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole("button", { name: "Processando..." })).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(4900));
    expect(screen.queryByText("Isso está demorando mais que o normal.")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.getByRole("status")).toHaveTextContent("Isso está demorando mais que o normal.");
    vi.useRealTimers();
    soltar();
    await screen.findByText(/pedido \/pedidos\/p7/);
  });
});
