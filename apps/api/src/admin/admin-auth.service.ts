import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { MSG_ADMIN_CREDENCIAL, MSG_ADMIN_TENTATIVAS } from "@gamebug/shared";
import { jwtVerify, SignJWT } from "jose";
import { ProblemException } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { ADMIN_TOKEN_MS } from "./admin-cookie";

/** Tentativas erradas por IP que bloqueiam o login... */
export const ADMIN_MAX_TENTATIVAS = 5;
/** ...dentro desta janela (hora real). */
export const ADMIN_JANELA_MS = 60_000;

const AUDIENCE = "gamebug-admin";
const SUBJECT = "admin";

const sha256 = (value: string): Buffer => createHash("sha256").update(value).digest();

/** 429 do login do admin, com os segundos do `Retry-After` (o controller põe o cabeçalho). */
export class AdminTentativasException extends ProblemException {
  constructor(readonly retryAfter: number) {
    super(HttpStatus.TOO_MANY_REQUESTS, MSG_ADMIN_TENTATIVAS);
  }
}

/**
 * Login do admin (um só: `admin` + `ADMIN_PASSWORD`). Token JWT HS256 com chave própria (derivada da
 * SECRET_KEY, então um token do produto nunca vale aqui), 8 h em hora real. Os revogados e as tentativas
 * erradas ficam em memória: o admin é um só.
 */
@Injectable()
export class AdminAuthService {
  private readonly key: Uint8Array;
  private readonly senha: Buffer;
  /** jti revogado → quando o token venceria (depois disso não precisa mais ser lembrado). */
  private readonly revogados = new Map<string, Date>();
  /** IP → instantes (ms, hora real) das tentativas erradas dentro da janela. */
  private readonly erradas = new Map<string, number[]>();

  constructor(
    @Inject(ENV) env: Env,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {
    this.key = sha256(`gamebug-admin:${env.SECRET_KEY}`);
    this.senha = sha256(env.ADMIN_PASSWORD);
  }

  /** Confere usuário e senha. Lança 429 com o IP bloqueado (mesmo com a senha certa) e 401 se errar. */
  async login(usuario: string, senha: string, ip: string): Promise<{ token: string; expiraEm: Date }> {
    const agora = this.realNow().getTime();
    const recentes = this.recentes(ip, agora);
    if (recentes.length >= ADMIN_MAX_TENTATIVAS) {
      const sai = recentes[0]! + ADMIN_JANELA_MS;
      throw new AdminTentativasException(Math.max(1, Math.ceil((sai - agora) / 1000)));
    }

    // Tempo constante: os dois hashes têm 32 bytes; o usuário é conferido depois, sem atalho.
    const senhaCerta = timingSafeEqual(sha256(senha), this.senha);
    if (!senhaCerta || usuario !== SUBJECT) {
      this.erradas.set(ip, [...recentes, agora]);
      throw new ProblemException(HttpStatus.UNAUTHORIZED, MSG_ADMIN_CREDENCIAL);
    }
    this.erradas.delete(ip);

    const exp = Math.floor((agora + ADMIN_TOKEN_MS) / 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setAudience(AUDIENCE)
      .setSubject(SUBJECT)
      .setJti(randomUUID())
      .setIssuedAt(Math.floor(agora / 1000))
      .setExpirationTime(exp)
      .sign(this.key);
    return { token, expiraEm: new Date(exp * 1000) };
  }

  /** Token válido (assinatura, audiência, validade em hora real e não revogado) ou null. */
  async verify(token: string): Promise<{ jti: string; expiraEm: Date } | null> {
    const agora = this.realNow();
    for (const [jti, expiraEm] of this.revogados) if (expiraEm <= agora) this.revogados.delete(jti);
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ["HS256"],
        audience: AUDIENCE,
        subject: SUBJECT,
        currentDate: agora,
      });
      const { jti, exp } = payload;
      if (typeof jti !== "string" || typeof exp !== "number" || this.revogados.has(jti)) return null;
      return { jti, expiraEm: new Date(exp * 1000) };
    } catch {
      return null;
    }
  }

  revoke(jti: string, expiraEm: Date): void {
    this.revogados.set(jti, expiraEm);
  }

  /** Tentativas erradas do IP ainda na janela; aproveita para esquecer os IPs sem nenhuma. */
  private recentes(ip: string, agora: number): number[] {
    const desde = agora - ADMIN_JANELA_MS;
    for (const [chave, lista] of this.erradas) {
      const dentro = lista.filter((t) => t > desde);
      if (dentro.length > 0) this.erradas.set(chave, dentro);
      else this.erradas.delete(chave);
    }
    return this.erradas.get(ip) ?? [];
  }
}
