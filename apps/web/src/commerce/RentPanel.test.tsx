import { MSG_PAGAMENTO_FORA, type GameDetail } from "@gamebug/shared";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { jogo, logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem, sentBody } from "@/test/api";
import { RentPanel } from "./RentPanel";
import { cart } from "./test-cart";

const AGORA = "2026-12-05T15:00:00.000Z";

function detalhe(over: Partial<GameDetail> = {}): GameDetail {
  return {
    ...jogo({ id: 7, slug: "farol-de-cobre", nome: "Farol de Cobre", preco: 89.9 }),
    descricao: "d",
    lancamento: "2024-03-15T00:00:00.000Z",
    aluguel: { dias_3: 13.9, dias_7: 22.9, dias_14: 35.9 },
    planos: [],
    promocao_termina_em: null,
    destaque: false,
    na_biblioteca: false,
    na_lista_desejos: false,
    incluso_na_assinatura: false,
    aluguel_atual: null,
    ...over,
  };
}

const rotas = {
  "GET /cart": { status: 200, body: cart([], { agora: AGORA }) },
};

async function abrir(over: Partial<GameDetail> = {}) {
  const r = renderComAuth(<RentPanel jogo={detalhe(over)} />, logado);
  await screen.findByRole("heading", { name: "Alugar Farol de Cobre" });
  return r;
}

const periodo = (n: number) => screen.getByRole("radio", { name: new RegExp(`^${n} dias — R[$]`) });

afterEach(cleanup);

describe("RentPanel", () => {
  test("sem período mostra Escolha o período.", async () => {
    const fetchMock = mockApi(rotas);
    await abrir();
    expect(screen.getByRole("radiogroup", { name: "Período" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByRole("textbox", { name: "Início" })).toHaveValue("05/12/2026");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha o período.");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  test("vence em atualiza com período e início", async () => {
    mockApi(rotas);
    await abrir();
    expect(screen.queryByText(/Vence em/)).toBeNull();
    await userEvent.click(periodo(3));
    expect(screen.getByText("Vence em 08/12/2026 às 00:00")).toBeInTheDocument();
    await userEvent.click(periodo(14));
    expect(screen.getByText("Vence em 19/12/2026 às 00:00")).toBeInTheDocument();
    const campo = screen.getByRole("textbox", { name: "Início" });
    await userEvent.clear(campo);
    await userEvent.type(campo, "30122026");
    await userEvent.click(periodo(3));
    expect(screen.getByText("Vence em 02/01/2027 às 00:00")).toBeInTheDocument();
  });

  test("erros de data: inválida, passado e além de 30 dias", async () => {
    const fetchMock = mockApi(rotas);
    await abrir();
    await userEvent.click(periodo(3));
    const campo = screen.getByRole("textbox", { name: "Início" });
    await userEvent.clear(campo);
    await userEvent.type(campo, "04122026");
    expect(await screen.findByRole("alert")).toHaveTextContent("A data de início não pode ser no passado.");
    await userEvent.clear(campo);
    await userEvent.type(campo, "05012027");
    expect(await screen.findByText("Escolha um início em até 30 dias.")).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, "3102");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByText("Data inválida.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  test("data incompleta só dá erro ao sair do campo", async () => {
    mockApi(rotas);
    await abrir();
    const campo = screen.getByRole("textbox", { name: "Início" });
    await userEvent.clear(campo);
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.type(campo, "0512");
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent("Data inválida.");
  });

  test("2ª edição: a data incompleta não pisca o erro enquanto se digita", async () => {
    mockApi(rotas);
    await abrir();
    const campo = screen.getByRole("textbox", { name: "Início" });
    await userEvent.clear(campo);
    await userEvent.type(campo, "0512");
    await userEvent.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent("Data inválida.");
    await userEvent.click(campo);
    await userEvent.clear(campo);
    await userEvent.type(campo, "0");
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.type(campo, "6122026");
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.clear(campo);
    await userEvent.type(campo, "07");
    expect(screen.queryByRole("alert")).toBeNull();
    // Ao enviar com a data incompleta, o erro volta; e some de novo ao voltar a digitar.
    await userEvent.click(periodo(3));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Data inválida.");
    await userEvent.type(campo, "1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("adicionar manda dias e inicio e mostra o aviso", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "POST /cart/items": { status: 201, body: cart([{ id: 7, slug: "farol-de-cobre", preco: 89.9 }]) },
    });
    await abrir();
    await userEvent.click(periodo(7));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado ao carrinho");
    expect(screen.getByRole("link", { name: "Ver carrinho" })).toHaveAttribute("href", "/carrinho");
    const n = fetchMock.mock.calls.findIndex(([, init]) => init?.method === "POST");
    expect(sentBody(fetchMock, n)).toEqual({
      jogo_id: 7,
      tipo: "aluguel",
      dias: 7,
      inicio: "2026-12-05",
    });
  });

  test("422 do servidor vai para o campo Início", async () => {
    mockApi({
      ...rotas,
      "POST /cart/items": problem(422, "Dados inválidos.", [
        { campo: "inicio", mensagem: "Escolha um início em até 30 dias." },
      ]),
    });
    await abrir();
    await userEvent.click(periodo(3));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    const campo = screen.getByRole("textbox", { name: "Início" });
    expect(await screen.findByText("Escolha um início em até 30 dias.")).toBeInTheDocument();
    expect(campo).toHaveAccessibleDescription("Escolha um início em até 30 dias.");
    expect(campo).toBeInvalid();
  });

  test("409 do servidor aparece num alerta", async () => {
    mockApi({ ...rotas, "POST /cart/items": problem(409, "Você já tem este jogo.") });
    await abrir();
    await userEvent.click(periodo(3));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Você já tem este jogo.");
  });

  test("modo renovação chama renewRental", async () => {
    const fetchMock = mockApi({
      ...rotas,
      "POST /rentals/r1/renew": { status: 201, body: cart([{ id: 7, slug: "farol-de-cobre", preco: 89.9 }]) },
    });
    await abrir({ aluguel_atual: { id: "r1", status: "ativo", vence_em: "2026-12-08T03:00:00.000Z" } });
    expect(screen.getByText("Alugado até 07/12/2026")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Início" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Escolher data" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Renovar" }));
    expect(await screen.findByText("Escolha o período.")).toBeInTheDocument();
    await userEvent.click(periodo(7));
    await userEvent.click(screen.getByRole("button", { name: "Renovar" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado ao carrinho");
    const n = fetchMock.mock.calls.findIndex(([u]) => u === "/api/rentals/r1/renew");
    expect(sentBody(fetchMock, n)).toEqual({ dias: 7 });
  });

  test("renovação com o pagamento fora: alerta com a mensagem e Tentar de novo repete", async () => {
    let n = 0;
    const fetchMock = mockApi({
      ...rotas,
      "POST /rentals/r1/renew": () =>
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
          : { status: 201, body: cart([{ id: 7, slug: "farol-de-cobre", preco: 89.9 }]) },
    });
    await abrir({ aluguel_atual: { id: "r1", status: "ativo", vence_em: "2026-12-08T03:00:00.000Z" } });
    await userEvent.click(periodo(7));
    await userEvent.click(screen.getByRole("button", { name: "Renovar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_PAGAMENTO_FORA);
    expect(periodo(7)).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado ao carrinho");
    const chamadas = fetchMock.mock.calls.filter(([u]) => u === "/api/rentals/r1/renew");
    expect(chamadas).toHaveLength(2);
  });

  test("Tentar de novo envia o período escolhido agora, e não o da falha", async () => {
    let n = 0;
    const fetchMock = mockApi({
      ...rotas,
      "POST /rentals/r1/renew": () =>
        n++ === 0
          ? problem(503, MSG_PAGAMENTO_FORA)
          : { status: 201, body: cart([{ id: 7, slug: "farol-de-cobre", preco: 89.9 }]) },
    });
    await abrir({ aluguel_atual: { id: "r1", status: "ativo", vence_em: "2026-12-08T03:00:00.000Z" } });
    await userEvent.click(periodo(7));
    await userEvent.click(screen.getByRole("button", { name: "Renovar" }));
    await screen.findByRole("alert");
    await userEvent.click(periodo(14));
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado ao carrinho");
    const segunda = fetchMock.mock.calls.findLastIndex(([u]) => u === "/api/rentals/r1/renew");
    expect(sentBody(fetchMock, segunda)).toEqual({ dias: 14 });
  });

  test("sem data-testid", async () => {
    mockApi(rotas);
    const { container } = await abrir();
    expect(container.querySelector("[data-testid]")).toBeNull();
  });
});
