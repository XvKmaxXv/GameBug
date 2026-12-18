import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { ToastProvider, Toaster, type ToastInput, useToasts } from "./Toaster";

let toast: (t: ToastInput) => void = () => undefined;

function Captura() {
  toast = useToasts().toast;
  return null;
}

function montar() {
  renderComAuth(
    <ToastProvider>
      <Captura />
      <Toaster />
    </ToastProvider>,
    logado,
  );
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("Toaster", () => {
  test("some sozinho em 6 s", () => {
    vi.useFakeTimers();
    montar();
    act(() => toast({ titulo: "Pedido GB-0001 confirmado", mensagem: "Seu pagamento foi aprovado." }));
    expect(screen.getByText("Pedido GB-0001 confirmado")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5999);
    });
    expect(screen.getByText("Pedido GB-0001 confirmado")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Pedido GB-0001 confirmado")).toBeNull();
  });

  test("no máximo 3: o 4º tira o mais antigo", () => {
    montar();
    act(() => {
      for (const n of [1, 2, 3, 4]) toast({ titulo: `Aviso ${n}` });
    });
    expect(screen.queryByText("Aviso 1")).toBeNull();
    for (const n of [2, 3, 4]) expect(screen.getByText(`Aviso ${n}`)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Fechar" })).toHaveLength(3);
  });

  test("o toast tirado pelo limite leva junto o seu timer", () => {
    vi.useFakeTimers();
    montar();
    const antes = vi.getTimerCount();
    act(() => {
      for (const n of [1, 2, 3, 4, 5]) toast({ titulo: `Toast ${n}` });
    });
    expect(screen.queryByText("Toast 2")).toBeNull();
    expect(vi.getTimerCount() - antes).toBe(3);
  });

  test('"Fechar" tira o toast antes do tempo', () => {
    montar();
    act(() => toast({ titulo: "Seu aluguel vence amanhã" }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByText("Seu aluguel vence amanhã")).toBeNull();
  });

  test('o texto fica numa região aria-live="polite"; o urgente, na "assertive"', () => {
    montar();
    act(() => {
      toast({ titulo: "Pedido GB-0002 confirmado", mensagem: "Seu pagamento foi aprovado." });
      toast({ titulo: "Manutenção programada", urgente: true });
    });
    const polite = screen.getByText("Pedido GB-0002 confirmado").closest("[aria-live]");
    expect(polite).toHaveAttribute("aria-live", "polite");
    expect(polite).toContainElement(screen.getByText("Seu pagamento foi aprovado."));
    expect(screen.getByText("Manutenção programada").closest("[aria-live]")).toHaveAttribute(
      "aria-live",
      "assertive",
    );
  });
});
