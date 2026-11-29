import { createHash } from "node:crypto";
import { afterEach, describe, expect, test } from "vitest";
import { clearFlags, hasVariant, loadFlags, saveFlags } from "./flags";
import { NOTICE_PLAIN } from "./ids";

const token = (nonce: string, id: string) =>
  createHash("sha256").update(`${nonce}:${id}`).digest("hex").slice(0, 16);

afterEach(() => localStorage.clear());

describe("flags de apresentação", () => {
  test("hasVariant true quando o token de sha256(nonce:id) está na lista", async () => {
    saveFlags({ nonce: "n1", tokens: ["aaaaaaaaaaaaaaaa", token("n1", NOTICE_PLAIN)] });
    expect(await hasVariant(NOTICE_PLAIN)).toBe(true);
  });

  test("hasVariant false com outro nonce, sem o token ou sem flags", async () => {
    saveFlags({ nonce: "n2", tokens: [token("n1", NOTICE_PLAIN)] });
    expect(await hasVariant(NOTICE_PLAIN)).toBe(false);
    clearFlags();
    expect(loadFlags()).toBeNull();
    expect(await hasVariant(NOTICE_PLAIN)).toBe(false);
  });

  test("lixo no localStorage é ignorado", async () => {
    localStorage.setItem("gb_apresentacao", "{nao-e-json");
    expect(loadFlags()).toBeNull();
    expect(await hasVariant(NOTICE_PLAIN)).toBe(false);
  });

  test("o localStorage não contém o id nem texto descritivo", () => {
    saveFlags({ nonce: "n1", tokens: [token("n1", NOTICE_PLAIN), "bbbbbbbbbbbbbbbb"] });
    const tudo = JSON.stringify({ ...localStorage });
    expect(tudo).not.toContain(NOTICE_PLAIN);
    expect(tudo).not.toMatch(/AUTH|aviso|anuncio|expir/i);
  });
});
