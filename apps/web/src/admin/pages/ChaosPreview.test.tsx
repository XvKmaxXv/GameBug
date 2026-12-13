import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem } from "@/test/api";
import { ChaosPreview } from "./ChaosPreview";

const bug = (codigo: string) => ({
  codigo,
  area: "catalogo",
  tipo: "funcional",
  severidade: "alta",
  descricao: `descrição de ${codigo}`,
  sintoma: `sintoma de ${codigo}`,
  frontend: false,
  escopo: "sessao",
  pacotes: [],
});

const chaos = (bugs_enabled = true) => ({
  status: 200,
  body: {
    seed: "cat-0005",
    chaos_bug_count: 5,
    bugs_enabled,
    bugs: [bug("T_A"), bug("T_B")],
    surpresas: [
      {
        tipo: "lentidao",
        aviso_segundos: 130,
        inicio_segundos: 190,
        fim_segundos: 310,
        atraso_ms: 3000,
      },
    ],
  },
});

afterEach(() => vi.unstubAllGlobals());

async function verSorteio(seed: string) {
  render(<ChaosPreview />);
  await userEvent.type(screen.getByLabelText("Seed"), seed);
  await userEvent.click(screen.getByRole("button", { name: "Ver sorteio" }));
}

describe("admin: prévia do chaos_user", () => {
  test("Ver sorteio chama a URL certa e lista bugs e surpresas", async () => {
    const fetchMock = mockApi({ "GET /admin/chaos?seed=cat-0005": chaos() });
    await verSorteio("cat-0005");
    const resultado = await screen.findByTestId("admin-chaos-resultado");
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual(["/api/admin/chaos?seed=cat-0005"]);
    expect(resultado).toHaveTextContent("CHAOS_BUG_COUNT: 5");
    expect(resultado).toHaveTextContent("BUGS_ENABLED: true");
    expect(within(resultado).getByText("T_A")).toBeInTheDocument();
    expect(within(resultado).getByText("T_B")).toBeInTheDocument();
    expect(resultado).toHaveTextContent("lentidao");
    expect(resultado).toHaveTextContent("+2 min 10 s");
    expect(resultado).toHaveTextContent("+3 min 10 s");
    expect(resultado).toHaveTextContent("+5 min 10 s");
    expect(resultado).not.toHaveTextContent("Com BUGS_ENABLED=false");
  });

  test("a seed vai codificada", async () => {
    const fetchMock = mockApi({ "GET /admin/chaos?seed=a%26b": chaos() });
    await verSorteio("a&b");
    await screen.findByTestId("admin-chaos-resultado");
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual(["/api/admin/chaos?seed=a%26b"]);
  });

  test("um 422 mostra o detail", async () => {
    mockApi({ "GET /admin/chaos?seed=x": problem(422, "seed precisa ter de 1 a 64 caracteres") });
    await verSorteio("x");
    const erro = await screen.findByTestId("admin-chaos-erro");
    expect(erro).toHaveAttribute("role", "alert");
    expect(erro).toHaveTextContent("seed precisa ter de 1 a 64 caracteres");
    expect(screen.queryByTestId("admin-chaos-resultado")).not.toBeInTheDocument();
  });

  test("um 422 com erro de campo mostra a mensagem da seed, não o detail genérico", async () => {
    mockApi({
      "GET /admin/chaos?seed=": problem(422, "Os dados enviados são inválidos.", [
        { campo: "seed", mensagem: "Seed inválida: use de 1 a 32 caracteres." },
      ]),
    });
    render(<ChaosPreview />);
    await userEvent.click(screen.getByRole("button", { name: "Ver sorteio" }));
    const erro = await screen.findByTestId("admin-chaos-erro");
    expect(erro).toHaveTextContent("Seed inválida: use de 1 a 32 caracteres.");
    expect(erro).not.toHaveTextContent("Os dados enviados");
  });

  test("bugs_enabled false mostra o aviso", async () => {
    mockApi({ "GET /admin/chaos?seed=cat-0005": chaos(false) });
    await verSorteio("cat-0005");
    expect(await screen.findByTestId("admin-chaos-resultado")).toHaveTextContent(
      "Com BUGS_ENABLED=false, o login não liga nenhum bug.",
    );
  });
});
