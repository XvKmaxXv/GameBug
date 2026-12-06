import { createHash } from "node:crypto";
import type { GameSummary } from "@gamebug/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AuthContext, type AuthValue } from "@/auth/AuthProvider";
import { saveFlags } from "@/presentation/flags";

export const ME_QA = {
  usuario: {
    login: "qa_user",
    nome: "qa_user",
    tipo: "pre_cadastrado" as const,
    nome_exibicao: "qa_user",
    tem_avatar: false,
  },
  sessao: {
    id: "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b",
    inicio: "2026-01-10T12:00:00.000Z",
    expira_em: "2026-01-10T14:00:00.000Z",
    agora: "2026-01-10T12:00:00.000Z",
    seed: null,
  },
};

/** Liga, no localStorage, as variações de apresentação informadas (como o servidor faria). */
export function ligarVariacoes(...ids: string[]) {
  const token = (id: string) => createHash("sha256").update(`n1:${id}`).digest("hex").slice(0, 16);
  saveFlags({ nonce: "n1", tokens: [...ids.map(token), "ffffffffffffffff"] });
}

export function renderComAuth(ui: ReactNode, auth: Partial<AuthValue> = {}, path = "/") {
  const value: AuthValue = {
    status: "anonimo",
    me: null,
    login: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={value}>
        <MemoryRouter
          initialEntries={[path]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          {ui}
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

export const logado: Partial<AuthValue> = { status: "logado", me: ME_QA };

export function jogo(over: Partial<GameSummary> = {}): GameSummary {
  return {
    id: 2,
    slug: "estrela-de-ferro",
    nome: "Estrela de Ferro",
    generos: [{ id: "acao", nome: "Ação" }],
    plataformas: [{ id: "pc", nome: "PC" }],
    classificacao: "14",
    preco: 100,
    preco_promocional: null,
    em_promocao: false,
    nota: 4.5,
    total_avaliacoes: 6,
    ...over,
  };
}
