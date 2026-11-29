import { describe, expect, it } from "vitest";
import { BugCatalog } from "../../src/bugs/catalog";
import { frontendTokens, TOKEN_SLOTS, tokenFor } from "../../src/bugs/opaque";

const catalogoComBugFrontend = new BugCatalog();
catalogoComBugFrontend.register({
  code: "BUG_VISUAL",
  area: "layout",
  type: "visual",
  severity: "baixa",
  description: "Imagem trocada",
  symptom: "Layout: imagem errada",
  frontend: true,
  scope: "sessao",
  presentationId: "0123456789abcdef",
});
catalogoComBugFrontend.register({
  code: "BUG_BACKEND",
  area: "carrinho",
  type: "calculo",
  severity: "alta",
  description: "Soma errada",
  symptom: "Carrinho: total errado",
  frontend: false,
  scope: "sessao",
});

describe("tokens opacos", () => {
  it("tokenFor é determinístico e tem 16 hexadecimais", () => {
    expect(tokenFor("n1", "BUG_VISUAL")).toBe(tokenFor("n1", "BUG_VISUAL"));
    expect(tokenFor("n1", "BUG_VISUAL")).toMatch(/^[0-9a-f]{16}$/);
  });
  it("tokenFor muda com o nonce", () =>
    expect(tokenFor("n1", "BUG_VISUAL")).not.toBe(tokenFor("n2", "BUG_VISUAL")));

  it("frontendTokens: sempre 32, contém o token do bug ativo, sem texto descritivo", () => {
    const toks = frontendTokens({ nonce: "n1", activeBugs: ["BUG_VISUAL"] }, catalogoComBugFrontend);
    expect(TOKEN_SLOTS).toBe(32);
    expect(toks).toHaveLength(32);
    expect(toks).toContain(tokenFor("n1", "0123456789abcdef"));
    expect(toks.join()).not.toMatch(/BUG/);
  });
  it("token deriva do presentationId, não do código", () => {
    const toks = frontendTokens({ nonce: "n1", activeBugs: ["BUG_VISUAL"] }, catalogoComBugFrontend);
    expect(toks).toContain(tokenFor("n1", "0123456789abcdef"));
    expect(toks).not.toContain(tokenFor("n1", "BUG_VISUAL"));
  });
  it("bug ativo sem frontend não gera token", () => {
    const toks = frontendTokens({ nonce: "n1", activeBugs: ["BUG_BACKEND"] }, catalogoComBugFrontend);
    expect(toks).toHaveLength(32);
    expect(toks).not.toContain(tokenFor("n1", "BUG_BACKEND"));
  });
  it("sem bugs ativos, 32 tokens no mesmo formato", () => {
    const toks = frontendTokens({ nonce: "n1", activeBugs: [] }, catalogoComBugFrontend);
    expect(toks).toHaveLength(32);
    for (const t of toks) expect(t).toMatch(/^[0-9a-f]{16}$/);
  });
});
