import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi, problem } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

const ID = "11111111-aaaa-4bbb-8ccc-000000000001";

const bug = (codigo: string, area: string, area_exercitada: boolean, extra: object = {}) => ({
  codigo,
  area,
  tipo: "funcional",
  severidade: "alta",
  descricao: `descrição de ${codigo}`,
  sintoma: `sintoma de ${codigo}`,
  frontend: false,
  area_exercitada,
  ...extra,
});

const detalhe = (extra: object = {}) => ({
  id: ID,
  usuario: "chaos_user",
  inicio: "2026-03-10T02:30:00.000Z",
  ultimo_acesso: "2026-03-10T03:15:20.000Z",
  seed: "cat-0005",
  bugs: 2,
  status: "ativa",
  motivo: null,
  tipo_usuario: "chaos",
  deslocamento_segundos: 266400,
  deslocamento_login_segundos: 0,
  bugs_sessao: [bug("BUG_CAT_X", "catalogo", true), bug("BUG_REN_Y", "rental", false, { frontend: true })],
  bugs_conta: [],
  areas: [
    { area: "autenticacao", primeira_vez: "2026-03-10T02:30:00.000Z" },
    { area: "catalogo", primeira_vez: "2026-03-10T02:31:10.000Z" },
  ],
  incidentes: [
    {
      tipo: "fora_do_ar",
      origem: "comando",
      inicio: "2026-03-10T02:40:00.000Z",
      fim: "2026-03-10T02:42:00.000Z",
      status: "encerrado",
    },
  ],
  eventos: [
    {
      tipo: "clock_advance",
      real_em: "2026-03-10T02:50:00.000Z",
      relogio_sessao_em: "2026-03-13T04:50:00.000Z",
      dados: { segundos: 266400 },
    },
  ],
  reproduzir: "Entre como `chaos_user` com a seed `cat-0005`.",
  ...extra,
});

afterEach(() => vi.unstubAllGlobals());

function abrir(body: unknown) {
  mockApi({ ...ADMIN_ME, [`GET /admin/sessions/${ID}`]: { status: 200, body } });
  renderAdmin(`/admin/sessoes/${ID}`);
}

describe("admin: detalhe da sessão", () => {
  test("bugs separados pelas áreas exercitadas", async () => {
    abrir(detalhe());
    expect(await screen.findByRole("heading", { level: 2, name: "Bugs ativos" })).toBeInTheDocument();
    const exercitadas = screen.getByTestId("admin-sessao-bugs-exercitadas");
    const naoTocadas = screen.getByTestId("admin-sessao-bugs-nao-tocadas");
    expect(within(exercitadas).getByText("Em áreas que a sessão exercitou")).toBeInTheDocument();
    expect(within(naoTocadas).getByText("Em áreas que a sessão não tocou")).toBeInTheDocument();

    const [cat] = within(exercitadas).getAllByTestId("admin-sessao-bug");
    expect(cat).toHaveTextContent("BUG_CAT_X");
    expect(cat).toHaveTextContent("catalogo");
    expect(cat).toHaveTextContent("descrição de BUG_CAT_X");
    expect(cat).toHaveTextContent("sintoma de BUG_CAT_X");
    expect(within(exercitadas).queryByText("BUG_REN_Y")).not.toBeInTheDocument();

    const [ren] = within(naoTocadas).getAllByTestId("admin-sessao-bug");
    expect(ren).toHaveTextContent("BUG_REN_Y");
    expect(ren).toHaveTextContent("Frontend: sim");
    expect(cat).toHaveTextContent("Frontend: não");
  });

  test("resumo, relógio da sessão e reproduzir", async () => {
    abrir(detalhe());
    const resumo = await screen.findByTestId("admin-sessao-resumo");
    expect(resumo).toHaveTextContent("chaos_user");
    expect(resumo).toHaveTextContent("09/03/2026 23:30:00");
    expect(resumo).toHaveTextContent("cat-0005");
    expect(resumo).toHaveTextContent("ativa");
    expect(screen.getByTestId("admin-sessao-relogio")).toHaveTextContent("relógio da sessão: +3 dias 2 h");
    expect(screen.getByTestId("admin-sessao-reproduzir")).toHaveTextContent(
      "Entre como `chaos_user` com a seed `cat-0005`.",
    );
  });

  test("Bugs da conta só aparece quando há", async () => {
    abrir(detalhe());
    await screen.findByTestId("admin-sessao-resumo");
    expect(screen.queryByText("Bugs da conta")).not.toBeInTheDocument();
    expect(screen.queryByTestId("admin-sessao-bugs-conta")).not.toBeInTheDocument();
  });

  test("com bugs na conta, mostra a seção", async () => {
    abrir(detalhe({ bugs_conta: [bug("BUG_AUTH_Z", "autenticacao", true)] }));
    const conta = await screen.findByTestId("admin-sessao-bugs-conta");
    expect(within(conta).getByRole("heading", { name: "Bugs da conta" })).toBeInTheDocument();
    expect(within(conta).getByTestId("admin-sessao-bug")).toHaveTextContent("BUG_AUTH_Z");
  });

  test("áreas com a primeira vez e a nota do login", async () => {
    abrir(detalhe());
    const areas = await screen.findByTestId("admin-sessao-areas");
    expect(areas).toHaveTextContent("catalogo");
    expect(areas).toHaveTextContent("09/03/2026 23:31:10");
    expect(areas).toHaveTextContent("O login sempre marca autenticação.");
  });

  test("incidente com a origem e evento com as duas horas", async () => {
    abrir(detalhe());
    const incidentes = await screen.findByTestId("admin-sessao-incidentes");
    expect(incidentes).toHaveTextContent("fora_do_ar");
    expect(incidentes).toHaveTextContent("comando");
    expect(incidentes).toHaveTextContent("09/03/2026 23:40:00");

    const eventos = screen.getByTestId("admin-sessao-eventos");
    expect(eventos).toHaveTextContent("clock_advance");
    expect(eventos).toHaveTextContent("09/03/2026 23:50:00");
    expect(eventos).toHaveTextContent("relógio da sessão: 13/03/2026 01:50:00");
  });

  test("404 mostra a mensagem", async () => {
    mockApi({ ...ADMIN_ME, [`GET /admin/sessions/${ID}`]: problem(404, "Sessão não encontrada.") });
    renderAdmin(`/admin/sessoes/${ID}`);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sessão não encontrada.");
  });
});
