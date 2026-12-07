import { describe, expect, it } from "vitest";
import { updateProfileSchema } from "@gamebug/shared";

const NOME = "O nome de exibição precisa ter de 2 a 40 caracteres.";

describe("updateProfileSchema", () => {
  it("aceita {}", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(true);
  });

  it("nome de 40 caracteres com espaços nas pontas passa; 41 não", () => {
    expect(updateProfileSchema.safeParse({ nome_exibicao: "  " + "a".repeat(40) + "  " }).success).toBe(true);
    const r = updateProfileSchema.safeParse({ nome_exibicao: "a".repeat(41) });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]).toMatchObject({ path: ["nome_exibicao"], message: NOME });
  });

  it("o mínimo do nome fica no serviço (1 caractere passa no schema)", () => {
    expect(updateProfileSchema.safeParse({ nome_exibicao: "A" }).success).toBe(true);
  });

  it("bio de 160 passa; 161 não", () => {
    expect(updateProfileSchema.safeParse({ bio: "b".repeat(160) }).success).toBe(true);
    const r = updateProfileSchema.safeParse({ bio: "b".repeat(161) });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues[0]).toMatchObject({
        path: ["bio"],
        message: "A bio pode ter no máximo 160 caracteres.",
      });
  });

  it("preferência não booleana aponta preferencias.<chave>", () => {
    const r = updateProfileSchema.safeParse({ preferencias: { avisos: "sim" } });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues[0]).toMatchObject({
        path: ["preferencias", "avisos"],
        message: "A preferência precisa ser true ou false.",
      });
  });
});
