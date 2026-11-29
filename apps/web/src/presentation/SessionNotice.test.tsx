import { createHash } from "node:crypto";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test } from "vitest";
import { saveFlags } from "./flags";
import { NOTICE_PLAIN } from "./ids";
import { SessionNotice } from "./SessionNotice";

const TEXTO = "Sua sessão expirou. Entre novamente.";
const token = (nonce: string, id: string) =>
  createHash("sha256").update(`${nonce}:${id}`).digest("hex").slice(0, 16);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionNotice />
    </MemoryRouter>,
  );

afterEach(() => localStorage.clear());

describe("aviso de sessão expirada", () => {
  test("sem variante: role=alert com o texto exato", async () => {
    saveFlags({ nonce: "n1", tokens: ["cccccccccccccccc"] });
    renderAt("/login?expirou=1");
    expect(await screen.findByRole("alert")).toHaveTextContent(TEXTO);
  });

  test("sem flags: role=alert", async () => {
    renderAt("/login?expirou=1");
    expect(await screen.findByRole("alert")).toHaveTextContent(TEXTO);
  });

  test("com variante: mesmo texto, sem role=alert", async () => {
    saveFlags({ nonce: "n1", tokens: [token("n1", NOTICE_PLAIN)] });
    renderAt("/login?expirou=1");
    expect(await screen.findByText(TEXTO)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("sem ?expirou não mostra nada", () => {
    renderAt("/login");
    expect(screen.queryByText(TEXTO)).toBeNull();
  });
});
