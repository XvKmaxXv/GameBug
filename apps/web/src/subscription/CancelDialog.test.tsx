import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { MODAL_PLAIN } from "@/presentation/ids";
import { CancelDialog } from "./CancelDialog";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function Host({
  onConfirmar = vi.fn(),
  onFechado = vi.fn(),
  erro,
}: {
  onConfirmar?: () => void;
  onFechado?: () => void;
  erro?: string;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Cancelar assinatura
      </button>
      {aberto && (
        <CancelDialog
          texto="Você mantém o acesso até 16/01/2026."
          erro={erro}
          onConfirmar={onConfirmar}
          onFechar={() => {
            onFechado();
            setAberto(false);
          }}
        />
      )}
    </>
  );
}

describe("CancelDialog", () => {
  test("é um modal acessível: papéis, foco, Tab preso, Esc fecha e devolve o foco", async () => {
    renderComAuth(<Host />, logado);
    const gatilho = screen.getByRole("button", { name: "Cancelar assinatura" });
    await userEvent.click(gatilho);
    const dialogo = screen.getByRole("dialog", { name: "Cancelar assinatura?" });
    expect(dialogo.getAttribute("aria-modal")).toBe("true");
    expect(dialogo.hasAttribute("data-testid")).toBe(false);
    expect(screen.getByText("Você mantém o acesso até 16/01/2026.")).toBeTruthy();
    const [confirmar, voltar] = Array.from(dialogo.querySelectorAll("button"));
    expect(document.activeElement).toBe(confirmar);
    await userEvent.tab();
    expect(document.activeElement).toBe(voltar);
    await userEvent.tab();
    expect(document.activeElement).toBe(confirmar);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(voltar);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(gatilho);
  });

  test("Voltar fecha e Cancelar assinatura confirma", async () => {
    const onConfirmar = vi.fn();
    renderComAuth(<Host onConfirmar={onConfirmar} />, logado);
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    await userEvent.click(dialogo.querySelector("button") as HTMLElement);
    expect(onConfirmar).toHaveBeenCalled();
  });

  test("com MODAL_PLAIN: sem role dialog, foco não entra e Esc não fecha", async () => {
    ligarVariacoes(MODAL_PLAIN);
    renderComAuth(<Host />, logado);
    const gatilho = screen.getByRole("button", { name: "Cancelar assinatura" });
    await userEvent.click(gatilho);
    expect(screen.getByText("Cancelar assinatura?")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(gatilho);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByText("Cancelar assinatura?")).toBeTruthy();
  });

  test("depois de fechar, o listener de teclado sai: Esc não faz mais nada", async () => {
    const onFechado = vi.fn();
    const remover = vi.spyOn(document, "removeEventListener");
    renderComAuth(<Host onFechado={onFechado} />, logado);
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    await userEvent.keyboard("{Escape}");
    expect(onFechado).toHaveBeenCalledTimes(1);
    expect(remover.mock.calls.some(([tipo]) => tipo === "keydown")).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(onFechado).toHaveBeenCalledTimes(1);
    remover.mockRestore();
  });

  test("mostra o erro dentro do diálogo como alerta", async () => {
    renderComAuth(<Host erro="Esta assinatura já foi cancelada." />, logado);
    await userEvent.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    const dialogo = screen.getByRole("dialog");
    expect(within(dialogo).getByRole("alert").textContent).toBe("Esta assinatura já foi cancelada.");
  });

  test("o Tab pula botões desativados", async () => {
    renderComAuth(<CancelDialog texto="x" onConfirmar={vi.fn()} onFechar={vi.fn()} ocupado />, logado);
    const voltar = screen.getByRole("button", { name: "Voltar" });
    expect(document.activeElement).toBe(voltar);
    await userEvent.tab();
    expect(document.activeElement).toBe(voltar);
  });
});
