import { vi } from "vitest";

type Handler =
  { status: number; body?: unknown } | ((init: RequestInit) => { status: number; body?: unknown });

/**
 * Simula a API: chaves "MÉTODO /caminho" (sem /api; a query entra no caminho, ex.: "GET /inbox?to=a%40b.test").
 * Chamadas sem rota respondem 404. Devolve o mock para conferir as chamadas.
 */
export function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn((url: string, init: RequestInit = {}): Promise<Response> => {
    const key = `${(init.method ?? "GET").toUpperCase()} ${url.replace(/^\/api/, "")}`;
    const handler = routes[key];
    const result = typeof handler === "function" ? handler(init) : handler;
    if (!result) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ type: "about:blank", title: "Não encontrado", status: 404, detail: key }),
          {
            status: 404,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      );
    }
    return Promise.resolve(
      new Response(result.body === undefined ? null : JSON.stringify(result.body), {
        status: result.status,
        headers: { "content-type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const problem = (status: number, detail: string, errors?: { campo: string; mensagem: string }[]) => ({
  status,
  body: { type: "about:blank", title: "Erro", status, detail, ...(errors ? { errors } : {}) },
});

/** Corpo JSON enviado na chamada `n` do mock. */
export function sentBody(fetchMock: ReturnType<typeof mockApi>, n: number): unknown {
  const init = fetchMock.mock.calls[n]?.[1];
  return init?.body ? JSON.parse(init.body as string) : undefined;
}

/**
 * A primeira chamada a `url` (com `method`, se informado) fica sem resposta (erro de rede); as
 * seguintes seguem o mock. Devolve uma função com a ordem das chamadas ("MÉTODO url").
 */
export function semRespostaUmaVez(fetchMock: ReturnType<typeof mockApi>, url: string, method?: string) {
  const base = fetchMock.getMockImplementation()!;
  const ordem: string[] = [];
  let falhou = false;
  fetchMock.mockImplementation(async (u: string, init: RequestInit = {}) => {
    const m = (init.method ?? "GET").toUpperCase();
    ordem.push(`${m} ${u}`);
    if (!falhou && u === url && (method === undefined || m === method)) {
      falhou = true;
      throw new TypeError("Failed to fetch");
    }
    return base(u, init);
  });
  return () => ordem;
}
