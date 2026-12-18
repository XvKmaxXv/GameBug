import { MSG_PAGAMENTO_FORA, type Subscription } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem, sentBody } from "@/test/api";
import { CHARGES_KEY, fetchCharges } from "./api";
import { MySubscription } from "./MySubscription";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const assinatura = (over: Partial<Subscription> = {}): Subscription => ({
  id: "s1",
  plano: "basico",
  status: "ativa",
  iniciada_em: "2026-01-01",
  teste_ate: null,
  periodo_inicio: "2026-12-01",
  periodo_fim: "2026-12-30",
  proxima_cobranca: { data: "2026-12-31", valor: 29.9, plano: "basico" },
  dia_ancora: 31,
  acesso_ate: null,
  downgrade_para: null,
  pendente_desde: null,
  motivo_recusa: null,
  encerrada_em: null,
  cartao: { final: "1111", validade: "12/30" },
  hoje: "2026-12-21",
  ...over,
});
const texto = (id: string) => (screen.getByTestId(id).textContent ?? "").replace(/\s/g, " ");
const abrir = (a: Subscription) => renderComAuth(<MySubscription assinatura={a} />, logado);
const rotas = {
  "GET /subscription": { status: 200, body: assinatura() },
  "GET /subscription/charges": { status: 200, body: [] },
  "GET /plans": { status: 200, body: [] },
};
const nomes = () => screen.getAllByRole("button").map((b) => b.textContent);

describe("MySubscription", () => {
  test("ativa: plano, status, próxima cobrança, cartão e ações", () => {
    abrir(
      assinatura({
        plano: "premium",
        proxima_cobranca: { data: "2026-12-12", valor: 49.9, plano: "premium" },
      }),
    );
    expect(texto("assinatura-plano")).toBe("Premium");
    expect(texto("assinatura-status")).toBe("Ativa");
    expect(texto("assinatura-proxima")).toBe("Próxima cobrança: R$ 49,90 em 12/12/2026");
    expect(texto("assinatura-cartao")).toBe("final 1111");
    expect(nomes()).toEqual(["Mudar para Básico", "Trocar cartão", "Cancelar assinatura"]);
  });

  test("próxima cobrança vem do preço do plano, mesmo com a API em centavos", () => {
    abrir(
      assinatura({
        plano: "premium",
        proxima_cobranca: { data: "2026-12-12", valor: 4990, plano: "premium" },
      }),
    );
    expect(texto("assinatura-proxima")).toBe("Próxima cobrança: R$ 49,90 em 12/12/2026");
  });

  test("Voltar no formulário do cartão limpa o erro antigo", async () => {
    mockApi({
      ...rotas,
      "PUT /subscription/card": problem(409, "Esta assinatura terminou. Assine de novo."),
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Trocar cartão" }));
    const form = screen.getByTestId("assinatura-form");
    for (const [rotulo, valor] of [
      ["Número do cartão", "4111111111111111"],
      ["Nome impresso no cartão", "Ana Souza"],
      ["Validade (MM/AA)", "1230"],
      ["CVV", "123"],
    ] as const) {
      await userEvent.click(within(form).getByLabelText(rotulo));
      await userEvent.paste(valor);
    }
    await userEvent.click(within(form).getByRole("button", { name: "Salvar cartão" }));
    await within(form).findByText(/Assine de novo/);
    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByText(/Assine de novo/)).toBeNull();
    expect(screen.queryByTestId("assinatura-erro")).toBeNull();
  });

  test("fechar o diálogo de cancelamento limpa o erro antigo", async () => {
    mockApi({
      ...rotas,
      "DELETE /subscription": problem(409, "Esta assinatura já foi cancelada."),
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    await within(await screen.findByRole("dialog")).findByText(/já foi cancelada/);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByTestId("assinatura-erro")).toBeNull();
  });

  test("Pagar agora recusado recarrega as cobranças", async () => {
    let leituras = 0;
    mockApi({
      ...rotas,
      "GET /subscription/charges": () => {
        leituras++;
        return { status: 200, body: [] };
      },
      "POST /subscription/retry": problem(402, "Pagamento recusado pelo emissor."),
    });
    const Leitor = () => {
      useQuery({ queryKey: CHARGES_KEY, queryFn: fetchCharges });
      return null;
    };
    renderComAuth(
      <>
        <Leitor />
        <MySubscription
          assinatura={assinatura({
            status: "pendente",
            proxima_cobranca: null,
            pendente_desde: "2026-12-10",
            motivo_recusa: "x",
          })}
        />
      </>,
      logado,
    );
    await waitFor(() => expect(leituras).toBe(1));
    await userEvent.click(screen.getByRole("button", { name: "Pagar agora" }));
    await screen.findByTestId("assinatura-erro");
    await waitFor(() => expect(leituras).toBe(2));
  });

  test("status em português", () => {
    abrir(assinatura({ status: "teste" }));
    expect(texto("assinatura-status")).toBe("Em teste grátis");
  });

  test("cancelada: acesso até e só Reativar e Trocar cartão", () => {
    abrir(assinatura({ status: "cancelada", proxima_cobranca: null, acesso_ate: "2026-12-30" }));
    expect(texto("assinatura-status")).toBe("Cancelada");
    expect(texto("assinatura-proxima")).toBe("Acesso até 30/12/2026");
    expect(nomes()).toEqual(["Reativar", "Trocar cartão"]);
  });

  test("downgrade agendado mostra o aviso e Manter Premium desfaz", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "PATCH /subscription": {
        status: 200,
        body: { assinatura: assinatura({ plano: "premium" }), cobranca: null },
      },
    });
    abrir(
      assinatura({
        plano: "premium",
        downgrade_para: "basico",
        proxima_cobranca: { data: "2026-12-31", valor: 29.9, plano: "basico" },
      }),
    );
    expect(texto("assinatura-downgrade")).toBe("Muda para Básico em 31/12/2026");
    await userEvent.click(screen.getByRole("button", { name: "Manter Premium" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(true));
    const n = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "PATCH");
    expect(sentBody(fetchMock, n)).toEqual({ plano: "premium" });
  });

  test("Mudar para Premium confirma com o valor proporcional do relógio do servidor", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "PATCH /subscription": {
        status: 200,
        body: { assinatura: assinatura({ plano: "premium" }), cobranca: null },
      },
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Mudar para Premium" }));
    // 20,00 x 10 dias restantes (21 a 30/12) / 30 dias do período = 6,67
    expect(texto("assinatura-upgrade-texto")).toContain("R$ 6,67");
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar mudança" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(true));
    const n = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "PATCH");
    expect(sentBody(fetchMock, n)).toEqual({ plano: "premium" });
  });

  test("erro da API aparece como alerta", async () => {
    mockApi({
      ...rotas,
      "POST /subscription/reactivate": problem(409, "Só uma assinatura cancelada pode ser reativada."),
    });
    abrir(assinatura({ status: "cancelada", proxima_cobranca: null, acesso_ate: "2026-12-30" }));
    await userEvent.click(screen.getByRole("button", { name: "Reativar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Só uma assinatura cancelada");
  });

  test("pendente: aviso com data = pendente_desde + 6, Pagar agora, Trocar cartão e Cancelar", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "POST /subscription/retry": problem(402, "Pagamento recusado pelo emissor."),
      "PUT /subscription/card": {
        status: 200,
        body: { assinatura: assinatura(), cobranca: null },
      },
    });
    abrir(
      assinatura({
        status: "pendente",
        proxima_cobranca: null,
        pendente_desde: "2026-12-10",
        motivo_recusa: "Saldo insuficiente.",
      }),
    );
    expect(screen.getByTestId("assinatura-aviso-pendente").textContent).toBe(
      "Não conseguimos cobrar a sua assinatura: Saldo insuficiente. Atualize o cartão até 16/12/2026 para não perder o acesso.",
    );
    expect(texto("assinatura-status")).toBe("Pagamento pendente");
    expect(nomes()).toEqual(["Pagar agora", "Trocar cartão", "Cancelar assinatura"]);
    await userEvent.click(screen.getByRole("button", { name: "Pagar agora" }));
    expect(
      (await screen.findAllByRole("alert")).some((a) => a.textContent?.includes("recusado pelo emissor")),
    ).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Trocar cartão" }));
    const form = screen.getByTestId("assinatura-form");
    for (const [rotulo, valor] of [
      ["Número do cartão", "4111111111111111"],
      ["Nome impresso no cartão", "Ana Souza"],
      ["Validade (MM/AA)", "1230"],
      ["CVV", "123"],
    ] as const) {
      await userEvent.click(within(form).getByLabelText(rotulo));
      await userEvent.paste(valor);
    }
    await userEvent.click(within(form).getByRole("button", { name: "Salvar cartão" }));
    await waitFor(() => expect(screen.queryByTestId("assinatura-form")).toBeNull());
    const n = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "PUT");
    expect(sentBody(fetchMock, n)).toEqual({
      cartao: { numero: "4111 1111 1111 1111", nome: "Ana Souza", validade: "12/30", cvv: "123" },
    });
  });

  test("Cancelar assinatura abre o diálogo com a data e envia DELETE ao confirmar", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "DELETE /subscription": {
        status: 200,
        body: assinatura({ status: "cancelada", proxima_cobranca: null, acesso_ate: "2026-12-30" }),
      },
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog", { name: "Cancelar assinatura?" });
    expect(within(dialogo).getByText("Você mantém o acesso até 30/12/2026.")).toBeTruthy();
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === "DELETE")).toBe(true);
  });

  test("mutação recarrega as cobranças (invalida os dados da assinatura)", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "DELETE /subscription": {
        status: 200,
        body: assinatura({ status: "cancelada", proxima_cobranca: null, acesso_ate: "2026-12-30" }),
      },
    });
    const leituras = () => fetchMock.mock.calls.filter(([u]) => u === "/api/subscription/charges").length;
    function Observador() {
      useQuery({ queryKey: CHARGES_KEY, queryFn: fetchCharges });
      return <MySubscription assinatura={assinatura()} />;
    }
    renderComAuth(<Observador />, logado);
    await waitFor(() => expect(leituras()).toBe(1));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(leituras()).toBe(2));
  });

  test("Pagar agora aprovado envia POST /subscription/retry", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "POST /subscription/retry": { status: 200, body: { assinatura: assinatura(), cobranca: null } },
    });
    abrir(
      assinatura({
        status: "pendente",
        proxima_cobranca: null,
        pendente_desde: "2026-12-10",
        motivo_recusa: "x",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Pagar agora" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u]) => u === "/api/subscription/retry")).toBe(true),
    );
    expect(screen.queryByTestId("assinatura-erro")).toBeNull();
  });

  test("em teste o upgrade confirma sem cobrança", async () => {
    abrir(assinatura({ status: "teste" }));
    await userEvent.click(screen.getByRole("button", { name: "Mudar para Premium" }));
    expect(texto("assinatura-upgrade-texto")).toContain("sem cobrança durante o teste");
  });

  test("Mudar para Básico envia PATCH { plano: basico }", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "PATCH /subscription": { status: 200, body: { assinatura: assinatura(), cobranca: null } },
    });
    abrir(assinatura({ plano: "premium" }));
    await userEvent.click(screen.getByRole("button", { name: "Mudar para Básico" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(true));
    const n = fetchMock.mock.calls.findIndex(([, i]) => i?.method === "PATCH");
    expect(sentBody(fetchMock, n)).toEqual({ plano: "basico" });
  });

  test("pendente: Cancelar assinatura com o texto de encerramento imediato", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "DELETE /subscription": {
        status: 200,
        body: assinatura({ status: "encerrada", proxima_cobranca: null }),
      },
    });
    abrir(
      assinatura({
        status: "pendente",
        proxima_cobranca: null,
        pendente_desde: "2026-12-10",
        motivo_recusa: "x",
      }),
    );
    expect(nomes()).toEqual(["Pagar agora", "Trocar cartão", "Cancelar assinatura"]);
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    expect(
      within(dialogo).getByText("A assinatura termina agora e você perde o acesso aos jogos do plano."),
    ).toBeTruthy();
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === "DELETE")).toBe(true));
  });

  test("erro no cancelamento aparece dentro do diálogo, que continua aberto", async () => {
    mockApi({
      ...rotas,
      "DELETE /subscription": problem(409, "Esta assinatura já foi cancelada."),
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    expect((await within(dialogo).findByRole("alert")).textContent).toBe("Esta assinatura já foi cancelada.");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByTestId("assinatura-erro")).toBeNull();
  });
  test("pagamento fora em Pagar agora: alerta com a mensagem e Tentar de novo repete", async () => {
    let n = 0;
    const fetchMock = mockApi({
      ...rotas,
      "POST /subscription/retry": () =>
        n++ === 0
          ? {
              status: 503,
              body: {
                type: "about:blank",
                title: "Serviço indisponível",
                status: 503,
                detail: MSG_PAGAMENTO_FORA,
                motivo: "pagamento_fora",
              },
            }
          : { status: 200, body: { assinatura: assinatura(), cobranca: null } },
    });
    abrir(
      assinatura({ status: "pendente", pendente_desde: "2026-12-20", motivo_recusa: "Saldo insuficiente" }),
    );
    await userEvent.click(screen.getByTestId("assinatura-pagar-agora"));
    expect(await screen.findByTestId("assinatura-erro")).toHaveTextContent(MSG_PAGAMENTO_FORA);
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByTestId("assinatura-erro")).toBeNull());
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/subscription/retry")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });

  test("sem resposta: o texto de conexão, sem a mensagem genérica", async () => {
    const fetchMock = mockApi(rotas);
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/subscription/retry") throw new TypeError("Failed to fetch");
      return base(url, init);
    });
    abrir(
      assinatura({ status: "pendente", pendente_desde: "2026-12-20", motivo_recusa: "Saldo insuficiente" }),
    );
    await userEvent.click(screen.getByTestId("assinatura-pagar-agora"));
    expect(await screen.findByTestId("assinatura-erro")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  test("o status da assinatura mudou: some o erro e o Tentar de novo da ação antiga", async () => {
    mockApi({ ...rotas, "POST /subscription/retry": problem(503, MSG_PAGAMENTO_FORA) });
    const pendente = assinatura({
      status: "pendente",
      pendente_desde: "2026-12-20",
      motivo_recusa: "Saldo insuficiente",
    });
    function Troca() {
      const [a, setA] = useState(pendente);
      return (
        <>
          <button type="button" onClick={() => setA({ ...pendente, status: "ativa", pendente_desde: null })}>
            Mudar status
          </button>
          <MySubscription assinatura={a} />
        </>
      );
    }
    renderComAuth(<Troca />, logado);
    await userEvent.click(screen.getByTestId("assinatura-pagar-agora"));
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mudar status" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull());
    expect(screen.queryByTestId("assinatura-erro")).toBeNull();
  });

  test("cancelamento sem resposta: Tentar de novo dentro do diálogo repete o DELETE", async () => {
    let n = 0;
    const fetchMock = mockApi({
      ...rotas,
      "DELETE /subscription": () =>
        n++ === 0
          ? problem(503, MSG_PAGAMENTO_FORA)
          : { status: 200, body: assinatura({ status: "cancelada", acesso_ate: "2026-12-30" }) },
    });
    abrir(assinatura());
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar assinatura" }));
    await userEvent.click(await within(dialogo).findByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "DELETE")).toHaveLength(2);
  });
});
