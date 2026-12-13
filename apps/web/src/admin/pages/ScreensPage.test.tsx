import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mockApi } from "@/test/api";
import { ADMIN_ME, renderAdmin } from "../test-utils";

afterEach(() => vi.unstubAllGlobals());

describe("admin: telas", () => {
  test("rota e classificação", async () => {
    mockApi({
      ...ADMIN_ME,
      "GET /admin/screens": {
        status: 200,
        body: {
          telas: [
            { rota: "/login", classificacao: "com_testid" },
            { rota: "/checkout", classificacao: "sem_nada" },
          ],
        },
      },
    });
    renderAdmin("/admin/telas");
    const tabela = await screen.findByTestId("admin-telas-tabela");
    expect(within(tabela).getByRole("columnheader", { name: "Rota" })).toBeInTheDocument();
    expect(within(tabela).getByRole("columnheader", { name: "Classificação" })).toBeInTheDocument();
    const checkout = within(tabela).getByRole("row", { name: /\/checkout/ });
    expect(checkout).toHaveTextContent("Sem data-testid");
    expect(within(tabela).getByRole("row", { name: /\/login/ })).toHaveTextContent("Com data-testid");
  });
});
