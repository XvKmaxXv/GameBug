import { cleanup, screen } from "@testing-library/react";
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

function Host({ onConfirmar = vi.fn() }: { onConfirmar?: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Cancelar assinatura
      </button>
      {aberto && (
        <CancelDialog dataAcesso="16/01/2026" onConfirmar={onConfirmar} onFechar={() => setAberto(false)} />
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
    expect(document.activeElement).not.toBe(gatilho.ownerDocument.querySelector("[role=dialog] button"));
    expect(document.activeElement).toBe(gatilho);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByText("Cancelar assinatura?")).toBeTruthy();
  });
});
