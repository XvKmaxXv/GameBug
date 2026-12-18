import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ligarVariacoes, logado, renderComAuth } from "@/catalog/test-utils";
import { DAYS_OPEN, GRID_PLAIN } from "@/presentation/ids";
import { DateField } from "./DateField";

const HOJE = "2026-12-05";
const MAX = "2027-01-04";

function Campo({
  onChange = () => {},
  inicial = HOJE,
}: {
  onChange?: (v: string) => void;
  inicial?: string;
}) {
  const [valor, setValor] = useState(inicial);
  return (
    <DateField
      label="Início"
      value={valor}
      onChange={(v) => {
        setValor(v);
        onChange(v);
      }}
      min={HOJE}
      max={MAX}
    />
  );
}

const abrirCalendario = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Escolher data" }));
  return screen.findByRole("dialog", { name: "Calendário" });
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("DateField", () => {
  test("digitar 05/12/2026 vira 2026-12-05", async () => {
    const onChange = vi.fn();
    renderComAuth(<Campo onChange={onChange} inicial="" />);
    const campo = screen.getByRole("textbox", { name: "Início" });
    await userEvent.type(campo, "05122026");
    expect(campo).toHaveValue("05/12/2026");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-05");
    await userEvent.clear(campo);
    await userEvent.type(campo, "31022026");
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  test("calendário por teclado: setas, Enter e Esc devolvendo o foco", async () => {
    const onChange = vi.fn();
    renderComAuth(<Campo onChange={onChange} />);
    const botao = screen.getByRole("button", { name: "Escolher data" });

    await abrirCalendario();
    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "5 de dezembro de 2026" })).toHaveFocus();
    expect(screen.getByRole("gridcell", { name: "5 de dezembro de 2026" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("gridcell", { name: "6 de dezembro de 2026" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("gridcell", { name: "13 de dezembro de 2026" })).toHaveFocus();
    await userEvent.keyboard("{PageDown}");
    expect(screen.getByRole("gridcell", { name: "13 de janeiro de 2027" })).toHaveFocus();
    await userEvent.keyboard("{PageUp}{ArrowLeft}");
    expect(screen.getByRole("gridcell", { name: "12 de dezembro de 2026" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-12");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(botao).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Início" })).toHaveValue("12/12/2026");

    await abrirCalendario();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(botao).toHaveFocus();
  });

  test("com o calendário aberto, o fundo não recebe cliques; clicar fora fecha e devolve o foco", async () => {
    const fora = vi.fn();
    renderComAuth(
      <>
        <Campo />
        <button type="button" onClick={fora}>
          Fora
        </button>
      </>,
    );
    const botao = screen.getByRole("button", { name: "Escolher data" });
    await abrirCalendario();
    await userEvent.click(screen.getByRole("button", { name: "Fora" }));
    expect(fora).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Calendário" })).toBeNull();
    expect(botao).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Fora" }));
    expect(fora).toHaveBeenCalledTimes(1);
  });

  test("dias fora da faixa desativados e anunciados", async () => {
    const onChange = vi.fn();
    renderComAuth(<Campo onChange={onChange} />);
    await abrirCalendario();
    expect(screen.getByRole("gridcell", { name: "4 de dezembro de 2026" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("gridcell", { name: "5 de dezembro de 2026" })).not.toHaveAttribute(
      "aria-disabled",
    );
    await userEvent.click(screen.getByRole("gridcell", { name: "4 de dezembro de 2026" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(screen.getByRole("gridcell", { name: "4 de janeiro de 2027" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(screen.getByRole("gridcell", { name: "5 de janeiro de 2027" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getByRole("gridcell", { name: "5 de dezembro de 2026" })).toBeInTheDocument();
  });

  test("sem valor, o foco inicial vai para o dia mínimo", async () => {
    renderComAuth(<Campo inicial="" />);
    await abrirCalendario();
    expect(screen.getByRole("gridcell", { name: "5 de dezembro de 2026" })).toHaveFocus();
  });

  test("Enter num dia desativado não faz nada", async () => {
    const onChange = vi.fn();
    renderComAuth(<Campo onChange={onChange} />);
    await abrirCalendario();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("gridcell", { name: "4 de dezembro de 2026" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("com DAYS_OPEN, ontem pode ser escolhido", async () => {
    ligarVariacoes(DAYS_OPEN);
    const onChange = vi.fn();
    renderComAuth(<Campo onChange={onChange} />, logado);
    await abrirCalendario();
    await waitFor(() =>
      expect(screen.getByRole("gridcell", { name: "4 de dezembro de 2026" })).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
    await userEvent.click(screen.getByRole("gridcell", { name: "4 de dezembro de 2026" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12-04");
  });

  test("com GRID_PLAIN, setas não movem e os dias não têm nome completo", async () => {
    ligarVariacoes(GRID_PLAIN);
    renderComAuth(<Campo />, logado);
    await abrirCalendario();
    const quatro = await screen.findByRole("gridcell", { name: "4" });
    expect(quatro).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByRole("gridcell", { name: "5 de dezembro de 2026" })).toBeNull();
    const cinco = screen.getByRole("gridcell", { name: "5" });
    cinco.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(cinco).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
