import { describe, expect, it } from "vitest";
import { hashPassword, needsRehash, verifyPassword } from "../../src/auth/passwords";

describe("senhas", () => {
  it("hash e verificação", async () => {
    const h = await hashPassword("segredo123");
    expect(h).toMatch(/^scrypt\$16384\$8\$5\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(await verifyPassword("segredo123", h)).toBe(true);
  });
  it("senha errada → false", async () =>
    expect(await verifyPassword("errada123", await hashPassword("segredo123"))).toBe(false));
  it("formato inválido → false", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "scrypt$abc")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$1$2$3$aaaa$bbbb")).toBe(false);
  });
  it("hashes diferentes para a mesma senha", async () =>
    expect(await hashPassword("segredo123")).not.toBe(await hashPassword("segredo123")));
  it("custo do OWASP (N=2^14, r=8, p=5): hash antigo com p=1 pede rehash; o atual, não", async () => {
    expect(needsRehash(await hashPassword("segredo123"))).toBe(false);
    expect(needsRehash("scrypt$16384$8$1$c2Fs$aGFzaA==")).toBe(true);
    expect(needsRehash("formato-invalido")).toBe(true);
  });
});
