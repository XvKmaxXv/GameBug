import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SlowHint } from "./SlowHint";
import { useSlowHint } from "./useSlowHint";

afterEach(() => vi.useRealTimers());

describe("useSlowHint", () => {
  test("falso aos 4,9 s, verdadeiro aos 5 s, falso ao desativar", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ ativo }) => useSlowHint(ativo), {
      initialProps: { ativo: true },
    });
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current).toBe(true);
    rerender({ ativo: false });
    expect(result.current).toBe(false);
  });

  test("desligado, nunca liga; religado, conta do zero", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ ativo }) => useSlowHint(ativo), {
      initialProps: { ativo: false },
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current).toBe(false);
    rerender({ ativo: true });
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
  });

  test("<SlowHint> mostra a dica num role=status depois de 5 s", () => {
    vi.useFakeTimers();
    render(<SlowHint ativo />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Isso está demorando mais que o normal.");
  });
});
