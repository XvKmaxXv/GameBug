import type { PlanInfo, Subscription } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jogo, ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { BADGE_SWAP, CONFIRM_SLOW, TRIAL_OPEN } from "@/presentation/ids";
import { mockApi, problem, sentBody } from "@/test/api";
import { SubscriptionPage } from "./SubscriptionPage";

const planos = (extra: Partial<PlanInfo> = {}): PlanInfo[] => [
  { id: "basico", nome: "Básico", preco: 29.9, jogos_inclusos: 10, teste_gratis_dias: 7, ...extra },
  { id: "premium", nome: "Premium", preco: 49.9, jogos_inclusos: 20, teste_gratis_dias: 7, ...extra },
];
const comLogin = { hoje: "2026-01-10", teste_gratis_disponivel: true };

const assinatura = (over: Partial<Subscription> = {}): Subscription => ({
  id: "s1",
  plano: "premium",
  status: "teste",
  iniciada_em: "2026-01-10",
  teste_ate: "2026-01-16",
  periodo_inicio: "2026-01-10",
  periodo_fim: "2026-01-16",
  proxima_cobranca: { data: "2026-01-17", valor: 49.9, plano: "premium" },
  dia_ancora: 17,
  acesso_ate: null,
  downgrade_para: null,
  pendente_desde: null,
  motivo_recusa: null,
  encerrada_em: null,
  cartao: { final: "1111", validade: "12/30" },
  hoje: "2026-01-10",
  ...over,
});

const capas = {
  "GET /games?plano=basico&tamanho=4": {
    status: 200,
    body: { itens: [jogo()], pagina: 1, tamanho: 4, total: 1, total_paginas: 1 },
  },
  "GET /games?plano=premium&tamanho=4": {
    status: 200,
    body: { itens: [jogo()], pagina: 1, tamanho: 4, total: 1, total_paginas: 1 },
  },
};

function Login() {
  const l = useLocation();
  return <p>login {l.pathname + l.search}</p>;
}

function abrir(auth = logado) {
  return renderComAuth(
    <Routes>
      <Route path="/assinatura" element={<SubscriptionPage />} />
      <Route path="/login" element={<Login />} />
    </Routes>,
    auth,
    "/assinatura",
  );
}

const semAssinatura = {
  status: 404,
  body: { type: "about:blank", title: "x", status: 404, detail: "Você não tem assinatura." },
};
const brl = (s: string) => s.replace(/\s/g, " ");

async function preencherCartao() {
  for (const [rotulo, valor] of [
    ["Número do cartão", "4111111111111111"],
    ["Nome impresso no cartão", "Ana Souza"],
    ["Validade (MM/AA)", "1230"],
    ["CVV", "123"],
  ] as const) {
    await userEvent.click(screen.getByLabelText(rotulo));
    await userEvent.paste(valor);
  }
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("SubscriptionPage", () => {
  test("sem login: comparativo, link dos jogos e Assinar leva ao login", async () => {
    mockApi({ "GET /plans": { status: 200, body: planos() }, ...capas });
    abrir({ status: "anonimo", me: null });
    expect(brl((await screen.findByTestId("plano-basico-preco")).textContent ?? "")).toBe("R$ 29,90/mês");
    expect(brl(screen.getByTestId("plano-premium-preco").textContent ?? "")).toBe("R$ 49,90/mês");
    expect(within(screen.getByTestId("plano-basico")).getByText("10 jogos")).toBeTruthy();
    expect(within(screen.getByTestId("plano-premium")).getByText("20 jogos")).toBeTruthy();
    const ver = within(screen.getByTestId("plano-basico")).getByRole("link", {
      name: "Ver os jogos do plano",
    });
    expect(ver.getAttribute("href")).toBe("/jogos?plano=basico");
    await userEvent.click(screen.getByTestId("plano-basico-assinar"));
    expect(await screen.findByText("login /login?volta=/assinatura")).toBeTruthy();
  });

  test("com login e sem assinatura: teste grátis abre o formulário e confirma", async () => {
    let criada = false;
    const fetchMock = mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": () => (criada ? { status: 200, body: assinatura() } : semAssinatura),
      "POST /subscription": () => {
        criada = true;
        return { status: 201, body: { assinatura: assinatura(), cobranca: null } };
      },
      ...capas,
    });
    abrir();
    await userEvent.click(await screen.findByTestId("plano-premium-teste"));
    expect(brl((await screen.findByTestId("assinatura-resumo")).textContent ?? "")).toBe(
      "Teste grátis até 16/01/2026, depois R$ 49,90/mês",
    );
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect(await screen.findByRole("heading", { name: "Minha assinatura" })).toBeTruthy();
    const post = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "POST");
    expect(sentBody(fetchMock, post)).toEqual({
      plano: "premium",
      teste_gratis: true,
      cartao: { numero: "4111 1111 1111 1111", nome: "Ana Souza", validade: "12/30", cvv: "123" },
    });
    expect(screen.getByText("Em teste grátis")).toBeTruthy();
  });

  test("Assinar (sem teste) envia teste_gratis false e mostra o resumo do plano", async () => {
    let criada = false;
    const fetchMock = mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": () =>
        criada ? { status: 200, body: assinatura({ status: "ativa" }) } : semAssinatura,
      "POST /subscription": () => {
        criada = true;
        return { status: 201, body: { assinatura: assinatura({ status: "ativa" }), cobranca: null } };
      },
      ...capas,
    });
    abrir();
    await userEvent.click(await screen.findByTestId("plano-basico-assinar"));
    expect(brl((await screen.findByTestId("assinatura-resumo")).textContent ?? "")).toBe(
      "Básico — R$ 29,90/mês",
    );
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    await screen.findByRole("heading", { name: "Minha assinatura" });
    const post = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "POST");
    expect((sentBody(fetchMock, post) as { plano: string; teste_gratis: boolean }).plano).toBe("basico");
    expect((sentBody(fetchMock, post) as { teste_gratis: boolean }).teste_gratis).toBe(false);
  });

  test("teste grátis disponível: o botão aparece nos dois planos", async () => {
    mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": semAssinatura,
      ...capas,
    });
    abrir();
    expect(await screen.findByTestId("plano-basico-teste")).toBeTruthy();
    expect(screen.getByTestId("plano-premium-teste")).toBeTruthy();
  });

  test("teste grátis já usado: com TRIAL_OPEN o botão continua nos dois planos", async () => {
    mockApi({
      "GET /plans": { status: 200, body: planos({ ...comLogin, teste_gratis_disponivel: false }) },
      "GET /subscription": semAssinatura,
      ...capas,
    });
    ligarVariacoes(TRIAL_OPEN);
    abrir();
    expect(await screen.findByTestId("plano-basico-teste")).toBeTruthy();
    expect(screen.getByTestId("plano-premium-teste")).toBeTruthy();
  });

  test("teste grátis já usado: o botão some; com TRIAL_OPEN continua", async () => {
    mockApi({
      "GET /plans": { status: 200, body: planos({ ...comLogin, teste_gratis_disponivel: false }) },
      "GET /subscription": semAssinatura,
      ...capas,
    });
    abrir();
    await screen.findByTestId("plano-premium-assinar");
    expect(screen.queryByTestId("plano-premium-teste")).toBeNull();
    cleanup();
    ligarVariacoes(TRIAL_OPEN);
    abrir();
    expect(await screen.findByTestId("plano-premium-teste")).toBeTruthy();
  });

  test("assinante Premium: selo 'Seu plano' no Premium; com BADGE_SWAP, no Básico", async () => {
    mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": { status: 200, body: assinatura() },
      ...capas,
    });
    abrir();
    expect(await within(await screen.findByTestId("plano-premium")).findByText("Seu plano")).toBeTruthy();
    expect(screen.getByTestId("plano-premium-selo")).toBeTruthy();
    expect(screen.queryByTestId("plano-basico-selo")).toBeNull();
    cleanup();
    ligarVariacoes(BADGE_SWAP);
    abrir();
    expect(await screen.findByTestId("plano-basico-selo")).toBeTruthy();
    expect(screen.queryByTestId("plano-premium-selo")).toBeNull();
  });

  test("erro nas cobranças avisa no histórico e Tentar novamente relê", async () => {
    let cobrancas: { status: number; body?: unknown } = problem(500, "Erro interno.");
    mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": { status: 200, body: assinatura() },
      "GET /subscription/charges": () => cobrancas,
      ...capas,
    });
    abrir();
    const historico = await screen.findByRole("region", { name: "Histórico de cobranças" });
    expect(await within(historico).findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar o histórico de cobranças.",
    );
    cobrancas = { status: 200, body: [] };
    await userEvent.click(within(historico).getByRole("button", { name: "Tentar novamente" }));
    expect(await within(historico).findByText("Nenhuma cobrança ainda.")).toBeInTheDocument();
  });

  test("402 vira alerta e 422 vira erro no campo", async () => {
    let resposta = problem(402, "Pagamento recusado pelo emissor.");
    mockApi({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": semAssinatura,
      "POST /subscription": () => resposta,
      ...capas,
    });
    abrir();
    await userEvent.click(await screen.findByTestId("plano-basico-assinar"));
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Pagamento recusado pelo emissor.");
    resposta = problem(422, "Dados inválidos.", [{ campo: "cartao.validade", mensagem: "Cartão vencido." }]);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect(await screen.findByText("Cartão vencido.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("CONFIRM_SLOW: o botão não desativa durante o envio; sem ela, desativa", async () => {
    let soltar: () => void = () => undefined;
    const rotas = () => ({
      "GET /plans": { status: 200, body: planos(comLogin) },
      "GET /subscription": semAssinatura,
      "POST /subscription": () => ({ status: 201, body: { assinatura: assinatura(), cobranca: null } }),
      ...capas,
    });
    const fetchMock = mockApi(rotas());
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if ((init?.method ?? "GET") === "POST") await new Promise<void>((r) => (soltar = r));
      return original(url, init);
    });
    abrir();
    await userEvent.click(await screen.findByTestId("plano-basico-assinar"));
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect(await screen.findByRole("button", { name: "Assinando..." })).toBeDisabled();
    soltar();
    await waitFor(() => screen.getByRole("heading", { name: "Minha assinatura" }));
    cleanup();

    ligarVariacoes(CONFIRM_SLOW);
    abrir();
    await userEvent.click(await screen.findByTestId("plano-basico-assinar"));
    await preencherCartao();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "POST").length).toBe(2));
    expect(screen.getByRole("button", { name: "Confirmar assinatura" })).toBeEnabled();
    expect(screen.queryByText("Assinando...")).toBeNull();
    soltar();
  });
});
