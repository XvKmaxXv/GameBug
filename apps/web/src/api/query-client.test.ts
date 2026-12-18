import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { ApiError, NetworkError } from "./client";
import { criarQueryClient } from "./query-client";

/** Um cliente com uma consulta já carregada e observada, e uma mutação que falha com `erro`. */
async function montar(erro: Error) {
  const client = criarQueryClient();
  const queryFn = vi.fn(() => Promise.resolve("dados"));
  const observer = new QueryObserver(client, { queryKey: ["algo"], queryFn });
  const parar = observer.subscribe(() => undefined);
  await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
  const falhar = () =>
    client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(erro) })
      .execute(undefined)
      .catch(() => undefined);
  return { client, queryFn, parar, falhar };
}

describe("criarQueryClient", () => {
  test("mutação sem resposta (NetworkError) relê as consultas", async () => {
    const { queryFn, parar, falhar } = await montar(new NetworkError());
    await falhar();
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    parar();
  });

  test("mutação com erro da API não relê nada", async () => {
    const { client, queryFn, parar, falhar } = await montar(
      new ApiError(409, { type: "about:blank", title: "Conflito", status: 409, detail: "Já existe." }),
    );
    // O onError do MutationCache roda antes de a mutação terminar: aqui ele já teria relido.
    await falhar();
    expect(client.getQueryState(["algo"])?.isInvalidated).toBe(false);
    expect(queryFn).toHaveBeenCalledTimes(1);
    parar();
  });
});
