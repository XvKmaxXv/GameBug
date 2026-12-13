import { describe, expect, it } from "vitest";
import { testDatabaseUrl } from "./db";

describe("banco dos testes", () => {
  it("o endereço padrão usa 127.0.0.1, e não localhost (conexão nova do pool em ~2 s no Windows)", () => {
    const anterior = process.env.TEST_DATABASE_URL;
    delete process.env.TEST_DATABASE_URL;
    try {
      expect(new URL(testDatabaseUrl()).hostname).toBe("127.0.0.1");
    } finally {
      if (anterior !== undefined) process.env.TEST_DATABASE_URL = anterior;
    }
  });
});
