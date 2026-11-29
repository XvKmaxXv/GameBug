import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  SECRET_KEY: "x".repeat(32),
  ADMIN_PASSWORD: "senha-admin",
};

describe("loadEnv", () => {
  it("falha sem SECRET_KEY", () => {
    const { SECRET_KEY: _omit, ...sem } = base;
    expect(() => loadEnv(sem)).toThrow(/SECRET_KEY/);
  });

  it("falha com SECRET_KEY de 31 caracteres", () =>
    expect(() => loadEnv({ ...base, SECRET_KEY: "x".repeat(31) })).toThrow(/SECRET_KEY/));

  it("falha sem ADMIN_PASSWORD", () => {
    const { ADMIN_PASSWORD: _omit, ...sem } = base;
    expect(() => loadEnv(sem)).toThrow(/ADMIN_PASSWORD/);
  });

  it("falha com CHAOS_BUG_COUNT negativo", () =>
    expect(() => loadEnv({ ...base, CHAOS_BUG_COUNT: "-1" })).toThrow(/CHAOS_BUG_COUNT/));

  it("lista todas as variáveis inválidas de uma vez", () => {
    const { SECRET_KEY: _s, ADMIN_PASSWORD: _a, ...sem } = base;
    let mensagem = "";
    try {
      loadEnv(sem);
    } catch (e) {
      mensagem = (e as Error).message;
    }
    expect(mensagem).toMatch(/SECRET_KEY/);
    expect(mensagem).toMatch(/ADMIN_PASSWORD/);
  });

  it("aplica os padrões", () => {
    expect(loadEnv(base)).toMatchObject({
      APP_ENV: "development",
      BUGS_ENABLED: true,
      CHAOS_BUG_COUNT: 5,
      PORT: 3000,
      CORS_ORIGINS: [],
    });
  });

  it("BUGS_ENABLED='false' vira false", () =>
    expect(loadEnv({ ...base, BUGS_ENABLED: "false" }).BUGS_ENABLED).toBe(false));

  it("CORS_ORIGINS separado por vírgula", () =>
    expect(loadEnv({ ...base, CORS_ORIGINS: "http://a.com, http://b.com" }).CORS_ORIGINS).toEqual([
      "http://a.com",
      "http://b.com",
    ]));
});
