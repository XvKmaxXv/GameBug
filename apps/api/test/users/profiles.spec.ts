import { describe, expect, it } from "vitest";
import { PACKS } from "../../src/bugs/packs";
import { PROFILES } from "../../src/users/profiles";

describe("perfis de teste", () => {
  it("12 perfis, e todo pacote de perfil fixed existe em PACKS", () => {
    expect(Object.keys(PROFILES)).toHaveLength(12);
    for (const p of Object.values(PROFILES)) {
      if (p.kind === "fixed") {
        expect(p.pack).not.toBeNull();
        expect(Object.keys(PACKS)).toContain(p.pack);
      } else {
        expect(p.pack).toBeNull();
      }
    }
  });
  it("tipo e pacote de cada perfil", () => {
    expect(PROFILES["qa_user"]).toEqual({ username: "qa_user", kind: "qa", pack: null });
    expect(PROFILES["chaos_user"]?.kind).toBe("chaos");
    expect(PROFILES["unstable_user"]?.kind).toBe("incident");
    expect(PROFILES["checkout_bug_user"]?.pack).toBe("checkout");
    expect(PROFILES["rental_bug_user"]?.pack).toBe("rental");
    expect(PROFILES["subscription_bug_user"]?.pack).toBe("subscription");
    expect(PROFILES["profile_bug_user"]?.pack).toBe("profile");
    expect(PROFILES["resilience_bug_user"]).toEqual({
      username: "resilience_bug_user",
      kind: "fixed",
      pack: "resilience",
    });
    expect(PROFILES["visual_bug_user"]?.pack).toBe("visual");
    expect(PROFILES["slow_user"]?.pack).toBe("slow");
    expect(PROFILES["flaky_user"]?.pack).toBe("flaky");
    expect(PROFILES["auth_bug_user"]).toEqual({ username: "auth_bug_user", kind: "fixed", pack: "auth" });
  });
  it("a chave de cada perfil é o próprio username", () => {
    for (const [k, p] of Object.entries(PROFILES)) expect(p.username).toBe(k);
  });
});
