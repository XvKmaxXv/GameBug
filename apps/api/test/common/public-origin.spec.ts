import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { PUBLIC_ORIGIN_SETTING, publicOrigin } from "../../src/common/public-origin";

function req(headers: Record<string, string>, configurada?: string): Request {
  const settings = new Map<string, unknown>([[PUBLIC_ORIGIN_SETTING, configurada]]);
  return {
    headers,
    protocol: "http",
    app: { get: (k: string) => settings.get(k) },
  } as unknown as Request;
}

describe("publicOrigin", () => {
  it("sem origem configurada: usa o Origin do navegador, senão protocolo + Host", () => {
    expect(publicOrigin(req({ origin: "http://127.0.0.1:8180" }))).toBe("http://127.0.0.1:8180");
    expect(publicOrigin(req({ host: "localhost:8180" }))).toBe("http://localhost:8180");
    expect(publicOrigin(req({}))).toBe("http://localhost:8180");
  });

  it("com PUBLIC_ORIGIN: ignora Origin e Host forjados (links dos e-mails não mudam de domínio)", () => {
    const r = req(
      { origin: "https://atacante.example", host: "atacante.example" },
      "https://gamebug.example",
    );
    expect(publicOrigin(r)).toBe("https://gamebug.example");
  });
});
