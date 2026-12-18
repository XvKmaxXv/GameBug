import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ME_QA, renderComAuth } from "@/catalog/test-utils";
import { MySessionPage } from "./MySessionPage";

afterEach(() => cleanup());

describe("MySessionPage", () => {
  test("datas em Brasília, mesmo com o navegador noutro fuso (perto da meia-noite UTC)", () => {
    const fuso = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      renderComAuth(<MySessionPage />, {
        status: "logado",
        me: {
          ...ME_QA,
          sessao: {
            ...ME_QA.sessao,
            inicio: "2026-01-10T01:30:00.000Z",
            expira_em: "2026-01-10T03:30:00.000Z",
            agora: "2026-01-10T02:59:59.000Z",
          },
        },
      });
      expect(screen.getByText("09/01/2026, 22:30:00")).toBeInTheDocument();
      expect(screen.getByText("10/01/2026, 00:30:00")).toBeInTheDocument();
      expect(screen.getByText("09/01/2026, 23:59:59")).toBeInTheDocument();
    } finally {
      if (fuso === undefined) delete process.env.TZ;
      else process.env.TZ = fuso;
    }
  });

  test("ao abrir, relê a sessão: a hora do relógio não fica a do cache", () => {
    const recarregar = vi.fn(() => Promise.resolve());
    renderComAuth(<MySessionPage />, { status: "logado", me: ME_QA, recarregar });
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
