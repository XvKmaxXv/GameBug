import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import { jwtVerify, SignJWT } from "jose";
import { authNow } from "../clock/clock";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";

export interface AccessClaims {
  readonly sid: string;
  readonly sub: string;
  readonly exp: number;
}

/** Token de acesso: JWT HS256 assinado com a SECRET_KEY, com tempos no relógio do login da sessão. */
@Injectable()
export class AccessTokenService {
  private readonly key: Uint8Array;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.key = new TextEncoder().encode(env.SECRET_KEY);
  }

  async sign(session: TestSession): Promise<{ token: string; expiresAt: Date }> {
    const iat = Math.floor(authNow(session).getTime() / 1000);
    const exp = iat + this.env.ACCESS_TOKEN_MINUTES * 60;
    const token = await new SignJWT({ sid: session.id })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(session.username)
      .setJti(randomUUID())
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(this.key);
    return { token, expiresAt: new Date(exp * 1000) };
  }

  /**
   * Confere só a assinatura (e que o algoritmo é HS256). O `exp` NÃO é conferido aqui:
   * `currentDate` no passado desliga a checagem do jose, e o guard compara o `exp` com o relógio do login.
   */
  async verify(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ["HS256"],
        currentDate: new Date(0),
      });
      const { sid, sub, exp } = payload;
      if (typeof sid !== "string" || typeof sub !== "string" || typeof exp !== "number") return null;
      return { sid, sub, exp };
    } catch {
      return null;
    }
  }
}
