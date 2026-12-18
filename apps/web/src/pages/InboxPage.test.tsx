import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi } from "@/test/api";
import { InboxMessagePage } from "./InboxMessagePage";
import { InboxPage } from "./InboxPage";

const MSG = {
  id: "0b7c2f4e-2d1a-4c3b-9e8f-1a2b3c4d5e6f",
  para: "ana@exemplo.test",
  assunto: "Confirme seu cadastro no GameBug",
  corpo_texto: "Olá, Ana!\n\nCódigo: 482913\nOu abra o link: http://localhost/confirmar?token=abc",
  corpo_html: "<p>Olá, Ana!</p><script>alert(1)</script>",
  links: ["http://localhost/confirmar?token=abc"],
  codigo: "482913",
  enviado_em: "2026-01-10T12:00:00.000Z",
  lido: false,
};

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/inbox/:id" element={<InboxMessagePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("caixa de e-mail", () => {
  test("lista mensagens do destinatário", async () => {
    mockApi({ "GET /inbox?to=ana%40exemplo.test": { status: 200, body: [MSG] } });
    renderAt("/inbox");
    await userEvent.type(screen.getByLabelText("Destinatário"), "ana@exemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Ver e-mails" }));
    const tabela = await screen.findByRole("table");
    const linhas = within(tabela).getAllByRole("row");
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toHaveTextContent("Confirme seu cadastro no GameBug");
    expect(linhas[1]).toHaveTextContent("Não lido");
    expect(
      within(linhas[1]!).getByRole("link", { name: "Confirme seu cadastro no GameBug" }),
    ).toHaveAttribute("href", `/inbox/${MSG.id}?to=ana%40exemplo.test`);
  });

  test("?to= já carrega a lista", async () => {
    mockApi({ "GET /inbox?to=ana%40exemplo.test": { status: 200, body: [MSG] } });
    renderAt("/inbox?to=ana%40exemplo.test");
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByLabelText("Destinatário")).toHaveValue("ana@exemplo.test");
  });

  test("lista vazia mostra Nenhum e-mail", async () => {
    mockApi({ "GET /inbox?to=vazio%40exemplo.test": { status: 200, body: [] } });
    renderAt("/inbox?to=vazio%40exemplo.test");
    expect(await screen.findByText("Nenhum e-mail para este destinatário.")).toBeInTheDocument();
  });

  test("destinatário inválido mostra o erro", async () => {
    mockApi({
      "GET /inbox?to=x": {
        status: 422,
        body: {
          type: "about:blank",
          title: "Dados inválidos",
          status: 422,
          detail: "Os dados enviados são inválidos.",
        },
      },
    });
    renderAt("/inbox?to=x");
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe um e-mail válido.");
  });

  test("sem resposta do servidor: o texto de conexão, na lista e na mensagem", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const semResposta = "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.";
    renderAt("/inbox?to=ana%40exemplo.test");
    expect(await screen.findByRole("alert")).toHaveTextContent(semResposta);
    cleanup();
    renderAt(`/inbox/${MSG.id}`);
    expect(await screen.findByRole("alert")).toHaveTextContent(semResposta);
  });

  test("abre, marca como lida e mostra o código e os links, sem executar HTML", async () => {
    const api = mockApi({
      [`GET /inbox/${MSG.id}`]: { status: 200, body: MSG },
      [`POST /inbox/${MSG.id}/read`]: { status: 204 },
    });
    renderAt(`/inbox/${MSG.id}?to=ana%40exemplo.test`);
    expect(await screen.findByRole("heading", { name: MSG.assunto })).toBeInTheDocument();
    expect(screen.getByText("482913")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: MSG.links[0]! })).toHaveAttribute("href", MSG.links[0]!);
    expect(document.querySelector("script")).toBeNull();
    expect(api.mock.calls.some((c) => c[0] === `/api/inbox/${MSG.id}/read`)).toBe(true);
    expect(screen.getByRole("link", { name: "Voltar para a caixa" })).toHaveAttribute(
      "href",
      "/inbox?to=ana%40exemplo.test",
    );
  });

  test("mensagem inexistente mostra o erro", async () => {
    mockApi({});
    renderAt("/inbox/nao-existe");
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail não encontrado.");
  });

  test("datas em Brasília, mesmo com o navegador noutro fuso (perto da meia-noite UTC)", async () => {
    const fuso = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      const msg = { ...MSG, enviado_em: "2026-01-10T01:30:00.000Z" };
      mockApi({
        "GET /inbox?to=ana%40exemplo.test": { status: 200, body: [msg] },
        [`GET /inbox/${MSG.id}`]: { status: 200, body: msg },
        [`POST /inbox/${MSG.id}/read`]: { status: 204 },
      });
      renderAt("/inbox?to=ana%40exemplo.test");
      expect(await screen.findByRole("table")).toHaveTextContent("09/01/2026, 22:30:00");
      await userEvent.click(screen.getByRole("link", { name: MSG.assunto }));
      expect(await screen.findByText("09/01/2026, 22:30:00")).toBeInTheDocument();
    } finally {
      if (fuso === undefined) delete process.env.TZ;
      else process.env.TZ = fuso;
    }
  });
});
