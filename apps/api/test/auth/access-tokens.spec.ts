import type { TestSession } from "@prisma/client";
import { decodeJwt, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { AccessTokenService } from "../../src/auth/access-tokens";
import { testEnv } from "../helpers/create-test-app";

const env = testEnv();
const svc = new AccessTokenService(env);
const sessao = (authClockOffsetSeconds = 0) =>
  ({
    id: "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b",
    username: "qa_user",
    authClockOffsetSeconds,
  }) as TestSession;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("AccessTokenService", () => {
  it("exp = iat + 15 min no relógio do login", async () => {
    const antes = Date.now();
    const { token, expiresAt } = await svc.sign(sessao(3600));
    const claims = decodeJwt(token);
    expect(claims.sub).toBe("qa_user");
    expect(claims["sid"]).toBe(sessao().id);
    expect(claims.exp! - claims.iat!).toBe(15 * 60);
    expect(claims.iat! * 1000).toBeGreaterThanOrEqual(Math.floor(antes / 1000) * 1000 + 3600_000);
    expect(expiresAt.getTime()).toBe(claims.exp! * 1000);
    expect(await svc.verify(token)).toMatchObject({ sid: sessao().id, sub: "qa_user", exp: claims.exp });
  });

  it("verify não rejeita pelo exp: quem compara com o relógio do login é o guard", async () => {
    const velho = await new SignJWT({ sid: "s" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("qa_user")
      .setIssuedAt(1_000_000)
      .setExpirationTime(1_000_900)
      .sign(new TextEncoder().encode(env.SECRET_KEY));
    expect(await svc.verify(velho)).toMatchObject({ sid: "s", exp: 1_000_900 });
  });

  it("token de outra chave → null", async () => {
    const outro = await new SignJWT({ sid: "s" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("qa_user")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode("outra-chave-com-pelo-menos-32-caracteres!"));
    expect(await svc.verify(outro)).toBeNull();
  });

  it("alg none → null", async () => {
    const t = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "qa_user", sid: "s", exp: 9_999_999_999 })}.`;
    expect(await svc.verify(t)).toBeNull();
  });

  it("payload editado → null", async () => {
    const { token } = await svc.sign(sessao());
    const [h, , s] = token.split(".");
    const editado = `${h}.${b64({ sub: "admin", sid: "outra", exp: 9_999_999_999 })}.${s}`;
    expect(await svc.verify(editado)).toBeNull();
  });

  it("lixo → null", async () => {
    for (const t of ["", "abc", "a.b.c", "Bearer x"]) expect(await svc.verify(t)).toBeNull();
  });

  it("sem sid ou sub → null", async () => {
    const t = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(env.SECRET_KEY));
    expect(await svc.verify(t)).toBeNull();
  });
});
