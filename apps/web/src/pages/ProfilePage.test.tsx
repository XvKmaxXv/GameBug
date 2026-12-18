import type { Profile } from "@gamebug/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem, semRespostaUmaVez, sentBody } from "@/test/api";
import { ProfilePage } from "./ProfilePage";

const perfil = (over: Partial<Profile> = {}): Profile => ({
  usuario: "qa_user",
  email: null,
  nome_exibicao: "qa_user",
  bio: "Amo estrela",
  tem_avatar: false,
  membro_desde: "2026-01-10T12:00:00.000Z",
  preferencias: { ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false },
  contagem: { biblioteca: 4, lista_desejos: 2, pedidos: 3 },
  ...over,
});

function abrir(inicial: Profile = perfil(), extra: Record<string, never> = {}) {
  const fetchMock = mockApi({
    "GET /profile": { status: 200, body: inicial },
    "GET /profile/history?pagina=1&ordem=data&direcao=desc": {
      status: 200,
      body: { itens: [], pagina: 1, por_pagina: 10, total: 0, total_paginas: 0 },
    },
    ...extra,
  });
  renderComAuth(
    <Routes>
      <Route path="/perfil" element={<ProfilePage />} />
    </Routes>,
    logado,
    "/perfil",
  );
  return fetchMock;
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const patches = (m: ReturnType<typeof mockApi>) =>
  m.mock.calls.map(([, i], n) => ({ i, n })).filter((c) => c.i?.method === "PATCH");

describe("ProfilePage", () => {
  test("usuário de teste: Usuário só leitura; conta: E-mail", async () => {
    abrir();
    const usuario = await screen.findByLabelText("Usuário");
    expect(usuario).toHaveValue("qa_user");
    expect(usuario).toHaveAttribute("readonly");
    expect(screen.queryByLabelText("E-mail")).toBeNull();
    cleanup();
    abrir(perfil({ usuario: null, email: "ana@gamebug.test", nome_exibicao: "Ana" }));
    expect(await screen.findByLabelText("E-mail")).toHaveValue("ana@gamebug.test");
    expect(screen.queryByLabelText("Usuário")).toBeNull();
  });

  test("nome, bio e o contador 11/160", async () => {
    abrir();
    expect(await screen.findByLabelText("Nome de exibição")).toHaveValue("qa_user");
    expect(screen.getByLabelText("Bio")).toHaveValue("Amo estrela");
    expect(screen.getByText("11/160")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Bio"), "!");
    expect(screen.getByText("12/160")).toBeInTheDocument();
  });

  test("Salvar envia PATCH e mostra Perfil atualizado.", async () => {
    const m = abrir(perfil(), {
      "PATCH /profile": { status: 200, body: perfil({ nome_exibicao: "Nova" }) } as never,
    });
    const nome = await screen.findByLabelText("Nome de exibição");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Nova");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    expect(sentBody(m, patches(m)[0]!.n)).toEqual({ nome_exibicao: "Nova", bio: "Amo estrela" });
  });

  test("Perfil atualizado. sai da tela quando o envio da foto começa (sem conviver com o erro dela)", async () => {
    URL.createObjectURL = vi.fn(() => "blob:previa");
    URL.revokeObjectURL = vi.fn();
    abrir(perfil(), {
      "PATCH /profile": { status: 200, body: perfil() } as never,
      "POST /profile/avatar": problem(422, "Os dados enviados são inválidos.", [
        { campo: "arquivo", mensagem: "Envie uma imagem PNG, JPEG ou WebP." },
      ]) as never,
    });
    await userEvent.click(await screen.findByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    await userEvent.upload(
      screen.getByLabelText("Enviar foto"),
      new File([new Uint8Array([1])], "x.png", { type: "image/png" }),
    );
    expect(await screen.findByText("Envie uma imagem PNG, JPEG ou WebP.")).toBeInTheDocument();
    expect(screen.queryByText("Perfil atualizado.")).toBeNull();
  });

  test("erro antigo da foto sai quando o perfil é salvo", async () => {
    URL.createObjectURL = vi.fn(() => "blob:previa");
    URL.revokeObjectURL = vi.fn();
    abrir(perfil(), {
      "PATCH /profile": { status: 200, body: perfil() } as never,
      "POST /profile/avatar": problem(422, "Os dados enviados são inválidos.", [
        { campo: "arquivo", mensagem: "Envie uma imagem PNG, JPEG ou WebP." },
      ]) as never,
    });
    await userEvent.upload(
      await screen.findByLabelText("Enviar foto"),
      new File([new Uint8Array([1])], "x.png", { type: "image/png" }),
    );
    expect(await screen.findByText("Envie uma imagem PNG, JPEG ou WebP.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    expect(screen.queryByText("Envie uma imagem PNG, JPEG ou WebP.")).toBeNull();
  });

  test("o seletor de arquivo nativo fica escondido; o rótulo Enviar foto é o botão", async () => {
    abrir(perfil());
    const input = await screen.findByLabelText("Enviar foto");
    expect(input).toHaveClass("sr-only");
    expect(screen.getByText("Enviar foto").closest("label")).toHaveAttribute("for", input.id);
  });

  test("Perfil atualizado. sai da tela ao editar um campo", async () => {
    abrir(perfil(), { "PATCH /profile": { status: 200, body: perfil() } as never });
    await userEvent.click(await screen.findByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Bio"), "!");
    expect(screen.queryByText("Perfil atualizado.")).toBeNull();
  });

  test("422 mostra a mensagem embaixo do campo nome_exibicao", async () => {
    abrir(perfil(), {
      "PATCH /profile": problem(422, "Os dados enviados são inválidos.", [
        { campo: "nome_exibicao", mensagem: "O nome de exibição precisa ter de 2 a 40 caracteres." },
      ]) as never,
    });
    const nome = await screen.findByLabelText("Nome de exibição");
    await userEvent.clear(nome);
    await userEvent.type(nome, "A");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    const msg = await screen.findByText("O nome de exibição precisa ter de 2 a 40 caracteres.");
    expect(nome).toHaveAccessibleDescription("O nome de exibição precisa ter de 2 a 40 caracteres.");
    expect(msg).toBeInTheDocument();
    expect(screen.queryByText("Perfil atualizado.")).toBeNull();
  });

  test("toggles refletem os valores iniciais", async () => {
    abrir();
    expect(await screen.findByRole("switch", { name: "Receber ofertas por e-mail" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("switch", { name: "Avisos de aluguel e assinatura" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("switch", { name: "Esconder jogos 18+" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  test("clicar num toggle envia PATCH na hora, só com aquela preferência", async () => {
    const m = abrir(perfil(), { "PATCH /profile": { status: 200, body: perfil() } as never });
    await userEvent.click(await screen.findByRole("switch", { name: "Esconder jogos 18+" }));
    expect(screen.getByRole("switch", { name: "Esconder jogos 18+" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await waitFor(() => expect(patches(m)).toHaveLength(1));
    expect(sentBody(m, patches(m)[0]!.n)).toEqual({ preferencias: { esconder_18: true } });
  });

  test("com 500, o toggle volta ao estado anterior e mostra o erro", async () => {
    abrir(perfil(), { "PATCH /profile": problem(500, "Erro interno.") as never });
    await userEvent.click(await screen.findByRole("switch", { name: "Avisos de aluguel e assinatura" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar a preferência.");
    expect(screen.getByRole("switch", { name: "Avisos de aluguel e assinatura" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("o cartão do jogador aparece em Shadow DOM e o switch dele grava perfil_publico", async () => {
    const m = abrir(perfil(), { "PATCH /profile": { status: 200, body: perfil() } as never });
    const cartao = await waitFor(() => {
      const el = document.querySelector("gb-cartao-jogador");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(document.body).queryByText("Jogos na biblioteca")).toBeNull();
    const raiz = cartao.shadowRoot!;
    expect(raiz.textContent).toContain("Jogos na biblioteca");
    const sw = raiz.querySelector<HTMLElement>('[role="switch"]')!;
    sw.click();
    await waitFor(() => expect(patches(m)).toHaveLength(1));
    expect(sentBody(m, patches(m)[0]!.n)).toEqual({ preferencias: { perfil_publico: true } });
    await waitFor(() => expect(raiz.querySelector('[role="status"]')?.textContent).toBe("Salvo"));
  });

  test("cartão: erro volta o valor anterior e mostra a falha", async () => {
    abrir(perfil(), { "PATCH /profile": problem(500, "Erro interno.") as never });
    const cartao = await waitFor(() => {
      const el = document.querySelector("gb-cartao-jogador");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const raiz = cartao.shadowRoot!;
    raiz.querySelector<HTMLElement>('[role="switch"]')!.click();
    await waitFor(() =>
      expect(raiz.querySelector('[role="status"]')?.textContent).toBe("Não foi possível salvar."),
    );
    expect(raiz.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");
  });

  test("cartão: se o PATCH deu certo e só recarregar o me falha, o switch não reverte", async () => {
    mockApi({
      "GET /profile": { status: 200, body: perfil() },
      "PATCH /profile": { status: 200, body: perfil() },
    });
    renderComAuth(
      <Routes>
        <Route path="/perfil" element={<ProfilePage />} />
      </Routes>,
      { ...logado, recarregar: () => Promise.reject(new Error("falhou")) },
      "/perfil",
    );
    const cartao = await waitFor(() => {
      const el = document.querySelector("gb-cartao-jogador");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const raiz = cartao.shadowRoot!;
    raiz.querySelector<HTMLElement>('[role="switch"]')!.click();
    await waitFor(() => expect(raiz.querySelector('[role="status"]')?.textContent).toBe("Salvo"));
    expect(raiz.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("true");
  });

  test("o contador conta como o servidor (unidades UTF-16): um emoji vale 2", async () => {
    abrir(perfil({ bio: "" }));
    await userEvent.type(await screen.findByLabelText("Bio"), "😀");
    expect(screen.getByText("2/160")).toBeInTheDocument();
  });

  test("o contador desconta os espaços das pontas, como o servidor", async () => {
    abrir(perfil({ bio: "" }));
    await userEvent.type(await screen.findByLabelText("Bio"), "  oi  ");
    expect(screen.getByText("2/160")).toBeInTheDocument();
  });

  test("a página não tem data-testid", async () => {
    abrir();
    await screen.findByLabelText("Bio");
    expect(document.body.querySelector("[data-testid]")).toBeNull();
  });
  test("salvar sem resposta: texto de conexão; Tentar de novo relê e envia os mesmos dados", async () => {
    const m = abrir(perfil(), {
      "PATCH /profile": { status: 200, body: perfil({ nome_exibicao: "Nova" }) } as never,
    });
    const ordem = semRespostaUmaVez(m, "/api/profile", "PATCH");
    const nome = await screen.findByLabelText("Nome de exibição");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Nova");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.",
    );
    const antes = ordem().length;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    const depois = ordem().slice(antes);
    expect(depois.indexOf("GET /api/profile")).toBeGreaterThanOrEqual(0);
    expect(depois.indexOf("GET /api/profile")).toBeLessThan(depois.indexOf("PATCH /api/profile"));
    const [um, dois] = patches(m);
    expect(sentBody(m, dois!.n)).toEqual(sentBody(m, um!.n));
  });

  test("Tentar de novo envia o que está nos campos agora, e não o da falha", async () => {
    const m = abrir(perfil(), {
      "PATCH /profile": { status: 200, body: perfil({ nome_exibicao: "Outra" }) } as never,
    });
    semRespostaUmaVez(m, "/api/profile", "PATCH");
    const nome = await screen.findByLabelText("Nome de exibição");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Nova");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await screen.findByRole("alert");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Outra");
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Perfil atualizado.")).toBeInTheDocument();
    const [, dois] = patches(m);
    expect(sentBody(m, dois!.n)).toMatchObject({ nome_exibicao: "Outra" });
  });
});
