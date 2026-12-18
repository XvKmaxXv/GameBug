import type { SubscriptionCard } from "@gamebug/shared";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth, variacoesProntas } from "@/catalog/test-utils";
import { CONFIRM_SLOW } from "@/presentation/ids";
import { CardForm } from "./CardForm";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function preencher(numero = "4111111111111111") {
  await userEvent.click(screen.getByLabelText("Número do cartão"));
  await userEvent.paste(numero);
  await userEvent.click(screen.getByLabelText("Nome impresso no cartão"));
  await userEvent.paste("Ana Souza");
  await userEvent.click(screen.getByLabelText("Validade (MM/AA)"));
  await userEvent.paste("1230");
  await userEvent.click(screen.getByLabelText("CVV"));
  await userEvent.paste("123");
}

const problema = (status: number, detail: string, errors?: { campo: string; mensagem: string }[]) => ({
  type: "about:blank",
  title: "Erro",
  status,
  detail,
  ...(errors ? { errors } : {}),
});

describe("CardForm", () => {
  test("mostra o resumo e envia o cartão com as máscaras aplicadas", async () => {
    const onSubmit = vi.fn<(c: SubscriptionCard) => Promise<void>>().mockResolvedValue();
    renderComAuth(
      <CardForm resumo="Premium — R$ 49,90/mês" botao="Confirmar assinatura" onSubmit={onSubmit} />,
    );
    expect(screen.getByText("Premium — R$ 49,90/mês")).toBeTruthy();
    await preencher();
    expect(screen.getByLabelText("Número do cartão")).toHaveValue("4111 1111 1111 1111");
    expect(screen.getByLabelText("Validade (MM/AA)")).toHaveValue("12/30");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      numero: "4111 1111 1111 1111",
      nome: "Ana Souza",
      validade: "12/30",
      cvv: "123",
    });
  });

  test("campos inválidos mostram erro e não enviam", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderComAuth(<CardForm resumo="x" botao="Confirmar assinatura" onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect(await screen.findAllByText(/inválido|obrigatório|precisa/i)).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("422 do servidor vira erro no campo; 402 vira alerta", async () => {
    const campo = problema(422, "Dados inválidos.", [
      { campo: "cartao.numero", mensagem: "Número de cartão inválido." },
    ]);
    renderComAuth(<CardForm resumo="x" botao="Ok" onSubmit={vi.fn()} erroServidor={campo} />);
    expect(await screen.findByText("Número de cartão inválido.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    renderComAuth(
      <CardForm
        resumo="x"
        botao="Ok"
        onSubmit={vi.fn()}
        erroServidor={problema(402, "Saldo insuficiente.")}
      />,
    );
    expect((await screen.findByRole("alert")).textContent).toContain("Saldo insuficiente.");
  });

  test("durante o envio fica desativado com 'Assinando...'; com CONFIRM_SLOW não", async () => {
    let soltar: () => void = () => undefined;
    const lento = vi.fn(() => new Promise<void>((r) => (soltar = r)));
    const { unmount } = renderComAuth(
      <CardForm resumo="x" botao="Confirmar assinatura" onSubmit={lento} />,
      logado,
    );
    await preencher();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    expect(await screen.findByRole("button", { name: "Assinando..." })).toBeDisabled();
    soltar();
    unmount();
    cleanup();

    ligarVariacoes(CONFIRM_SLOW);
    lento.mockClear();
    renderComAuth(<CardForm resumo="x" botao="Confirmar assinatura" onSubmit={lento} />, logado);
    await variacoesProntas();
    await preencher();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar assinatura" }));
    // O envio já começou (o "Assinando..." apareceria junto com a chamada).
    await waitFor(() => expect(lento).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Confirmar assinatura" })).toBeEnabled();
    expect(screen.queryByText("Assinando...")).toBeNull();
    soltar();
  });
});
