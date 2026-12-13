import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { ConfirmInline } from "./ConfirmInline";

function Teste({ onConfirmar }: { onConfirmar: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setAberto(true)}>
        Excluir
      </button>
      {aberto && (
        <ConfirmInline
          pergunta="Excluir o pacote meu_pacote?"
          onConfirmar={onConfirmar}
          onCancelar={() => setAberto(false)}
        />
      )}
    </div>
  );
}

describe("ConfirmInline", () => {
  test("abre com a pergunta e o foco em Confirmar", async () => {
    const onConfirmar = vi.fn();
    render(<Teste onConfirmar={onConfirmar} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const dialogo = screen.getByRole("alertdialog", { name: "Excluir o pacote meu_pacote?" });
    expect(dialogo).toHaveTextContent("Excluir o pacote meu_pacote?");
    expect(screen.getByTestId("admin-confirmar")).toHaveFocus();
    await userEvent.click(screen.getByTestId("admin-confirmar"));
    expect(onConfirmar).toHaveBeenCalledOnce();
  });

  test("Esc cancela e devolve o foco ao botão que abriu", async () => {
    const onConfirmar = vi.fn();
    render(<Teste onConfirmar={onConfirmar} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveFocus();
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  test("Cancelar fecha e devolve o foco", async () => {
    const onConfirmar = vi.fn();
    render(<Teste onConfirmar={onConfirmar} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await userEvent.click(screen.getByTestId("admin-confirmar-cancelar"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveFocus();
    expect(onConfirmar).not.toHaveBeenCalled();
  });
});
