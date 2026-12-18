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

  it.each(["", "0x10", "1e3", " 5", "5.0", "+5"])(
    "inteiros aceitam só dígitos decimais (recusa %j)",
    (valor) => {
      expect(() => loadEnv({ ...base, PORT: valor })).toThrow(/PORT: inteiro maior ou igual a 1/);
      expect(() => loadEnv({ ...base, CHAOS_BUG_COUNT: valor })).toThrow(
        /CHAOS_BUG_COUNT: inteiro maior ou igual a 0/,
      );
    },
  );

  it("inteiro decimal válido é aceito", () => {
    expect(loadEnv({ ...base, PORT: "8080", CHAOS_BUG_COUNT: "0" })).toMatchObject({
      PORT: 8080,
      CHAOS_BUG_COUNT: 0,
    });
  });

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

  it("prazos padrão", () => {
    const env = loadEnv(base);
    expect(env.ACCESS_TOKEN_MINUTES).toBe(15);
    expect(env.SESSION_IDLE_MINUTES).toBe(30);
    expect(env.SESSION_MAX_HOURS).toBe(2);
    expect(env.TEST_USERS_PASSWORD).toBe("gamebug123");
  });

  it("prazos inválidos são recusados", () => {
    expect(() => loadEnv({ ...base, ACCESS_TOKEN_MINUTES: "0" })).toThrow(/ACCESS_TOKEN_MINUTES/);
    expect(() => loadEnv({ ...base, SESSION_IDLE_MINUTES: "x" })).toThrow(/SESSION_IDLE_MINUTES/);
    expect(() => loadEnv({ ...base, SESSION_MAX_HOURS: "0" })).toThrow(/SESSION_MAX_HOURS/);
    expect(() => loadEnv({ ...base, TEST_USERS_PASSWORD: "curta" })).toThrow(/TEST_USERS_PASSWORD/);
  });

  it("production recusa segredos de exemplo", () => {
    const prod = { ...base, APP_ENV: "production", PUBLIC_ORIGIN: "https://gamebug.example" };
    expect(() =>
      loadEnv({ ...prod, SECRET_KEY: "TROQUE-esta-chave-por-uma-aleatoria-de-32-ou-mais" }),
    ).toThrow(/SECRET_KEY: valor de exemplo; troque antes de publicar/);
    expect(() => loadEnv({ ...prod, ADMIN_PASSWORD: "TROQUE-admin" })).toThrow(
      /ADMIN_PASSWORD: valor de exemplo; troque antes de publicar/,
    );
  });

  it("production recusa a senha padrão do banco", () => {
    const prod = { ...base, APP_ENV: "production", PUBLIC_ORIGIN: "https://gamebug.example" };
    expect(() => loadEnv({ ...prod, DATABASE_URL: "postgresql://gamebug:gamebug@db:5432/gamebug" })).toThrow(
      /DATABASE_URL: valor de exemplo; troque antes de publicar/,
    );
    expect(() =>
      loadEnv({ ...prod, DATABASE_URL: "postgresql://gamebug:s3nh4-forte@db:5432/gamebug" }),
    ).not.toThrow();
  });

  it("production recusa a senha de exemplo TROQUE do banco", () => {
    const prod = { ...base, APP_ENV: "production", PUBLIC_ORIGIN: "https://gamebug.example" };
    expect(() =>
      loadEnv({ ...prod, DATABASE_URL: "postgresql://gamebug:TROQUE-senha-do-banco@db:5432/gamebug" }),
    ).toThrow(/DATABASE_URL: valor de exemplo; troque antes de publicar/);
  });

  it("proxy e limites: padrões e valor inválido", () => {
    expect(loadEnv(base)).toMatchObject({
      TRUST_PROXY_HOPS: 1,
      RATE_LIMIT_PER_MINUTE: 0,
      RATE_LIMIT_LOGIN_PER_MINUTE: 0,
    });
    expect(() => loadEnv({ ...base, TRUST_PROXY_HOPS: "-1" })).toThrow(/TRUST_PROXY_HOPS/);
  });

  it("development aceita os de exemplo", () => {
    expect(() =>
      loadEnv({
        ...base,
        APP_ENV: "development",
        SECRET_KEY: "TROQUE-esta-chave-por-uma-aleatoria-de-32-ou-mais",
        ADMIN_PASSWORD: "TROQUE-admin",
      }),
    ).not.toThrow();
  });
});

describe("PUBLIC_ORIGIN", () => {
  const prod = {
    ...base,
    APP_ENV: "production",
    DATABASE_URL: "postgresql://gamebug:s3nh4-forte@db:5432/gamebug",
  };

  it("vira só a origem (sem barra, caminho ou porta padrão)", () => {
    expect(loadEnv({ ...base, PUBLIC_ORIGIN: "https://gamebug.example:443/" }).PUBLIC_ORIGIN).toBe(
      "https://gamebug.example",
    );
    expect(loadEnv({ ...base, PUBLIC_ORIGIN: "http://localhost:8180" }).PUBLIC_ORIGIN).toBe(
      "http://localhost:8180",
    );
    expect(loadEnv(base).PUBLIC_ORIGIN).toBeUndefined();
  });

  it("recusa o que não é http(s)", () => {
    expect(() => loadEnv({ ...base, PUBLIC_ORIGIN: "javascript:alert(1)" })).toThrow(/PUBLIC_ORIGIN/);
    expect(() => loadEnv({ ...base, PUBLIC_ORIGIN: "gamebug.example" })).toThrow(/PUBLIC_ORIGIN/);
  });

  it("production exige PUBLIC_ORIGIN", () => {
    expect(() => loadEnv(prod)).toThrow(/PUBLIC_ORIGIN: obrigatória em production/);
    expect(() => loadEnv({ ...prod, PUBLIC_ORIGIN: "https://gamebug.example" })).not.toThrow();
  });
});
