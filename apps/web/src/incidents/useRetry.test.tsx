import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { ApiError, NetworkError } from "@/api/client";
import { RetryButton } from "./RetryButton";
import { useRetry } from "./useRetry";

const erro503 = new ApiError(503, {
  type: "about:blank",
  title: "Serviço indisponível",
  status: 503,
  detail: "",
});
const erro409 = new ApiError(409, { type: "about:blank", title: "Conflito", status: 409, detail: "" });

/** Uma ação que falha com os erros da lista, em ordem, e depois dá certo. */
function Acao({ erros, reler }: { erros: unknown[]; reler: () => Promise<unknown> }) {
  const retry = useRetry(reler);
  const [feitas, setFeitas] = useState(0);
  const [n] = useState(() => ({ atual: 0 }));
  const agir = (): Promise<void> => {
    retry.limpar();
    setFeitas((f) => f + 1);
    const e = erros[n.atual++];
    if (e) retry.falhou(e, agir);
    return Promise.resolve();
  };
  return (
    <>
      <button type="button" onClick={() => void agir()}>
        Agir
      </button>
      <p>feitas: {feitas}</p>
      <RetryButton retry={retry} />
    </>
  );
}

function montar(erros: unknown[], reler: () => Promise<unknown> = () => Promise.resolve()) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Acao erros={erros} reler={reler} />
    </QueryClientProvider>,
  );
}

const clicar = (el: HTMLElement) => act(() => Promise.resolve(fireEvent.click(el)));

const tentar = () => screen.queryByRole("button", { name: "Tentar de novo" });

describe("useRetry", () => {
  test("sem resposta: relê os dados, espera a releitura e só então repete; o botão fica desativado", async () => {
    let soltar = () => {};
    const reler = vi.fn(() => new Promise<void>((r) => (soltar = r)));
    montar([new NetworkError()], reler);
    await clicar(screen.getByRole("button", { name: "Agir" }));
    expect(tentar()).toBeEnabled();
    await clicar(tentar()!);
    expect(reler).toHaveBeenCalledTimes(1);
    expect(screen.getByText("feitas: 1")).toBeInTheDocument();
    expect(tentar()).toBeDisabled();
    await clicar(tentar()!);
    expect(reler).toHaveBeenCalledTimes(1);
    await act(() => Promise.resolve(soltar()));
    expect(screen.getByText("feitas: 2")).toBeInTheDocument();
    expect(tentar()).toBeNull();
  });

  test("503: nada foi gravado, repete sem reler", async () => {
    const reler = vi.fn(() => Promise.resolve());
    montar([erro503], reler);
    await clicar(screen.getByRole("button", { name: "Agir" }));
    await clicar(tentar()!);
    expect(reler).not.toHaveBeenCalled();
    expect(screen.getByText("feitas: 2")).toBeInTheDocument();
  });

  test("outros erros (409...) não oferecem Tentar de novo", async () => {
    montar([erro409]);
    await clicar(screen.getByRole("button", { name: "Agir" }));
    expect(tentar()).toBeNull();
  });

  test("falhou de novo: a oferta continua", async () => {
    montar([new NetworkError(), new NetworkError()]);
    await clicar(screen.getByRole("button", { name: "Agir" }));
    await clicar(tentar()!);
    expect(screen.getByText("feitas: 2")).toBeInTheDocument();
    expect(tentar()).toBeEnabled();
  });
});
