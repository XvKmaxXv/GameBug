import { timingSafeEqual } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { LoginResponse, MeResponse } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { AccountsService } from "../accounts/accounts.service";
import { isActive } from "../bugs/active";
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { ProfileState } from "../profile/profile-state";
import { SESSAO_INVALIDA, SessionsService } from "../sessions/sessions.service";
import { CustomUsersService } from "../users/custom-users.service";
import { PROFILES } from "../users/profiles";
import { AccessTokenService } from "./access-tokens";
import { hashPassword, needsRehash, verifyPassword } from "./passwords";
import { RefreshTokenService } from "./refresh-tokens";

export const CREDENCIAL_INVALIDA = "Usuário ou senha inválidos.";
export const CONTA_PENDENTE = "Confirme seu e-mail antes de entrar.";

/** Resultado de um login ou renovação: o corpo da resposta e os dois tokens para os cookies. */
export interface IssuedTokens {
  readonly body: LoginResponse;
  readonly access: string;
  readonly refresh: string;
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly sessions: SessionsService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly accounts: AccountsService,
    private readonly profile: ProfileState,
    private readonly customUsers: CustomUsersService,
  ) {}

  async login(usuario: string, senha: string, seed?: string): Promise<IssuedTokens> {
    const invalido = () => new ProblemException(HttpStatus.UNAUTHORIZED, CREDENCIAL_INVALIDA);
    let session: TestSession;
    if (usuario.includes("@")) {
      const account = await this.accounts.findByEmail(usuario);
      if (!account || !(await verifyPassword(senha, account.passwordHash))) throw invalido();
      if (account.status !== "ativa") throw new ProblemException(HttpStatus.FORBIDDEN, CONTA_PENDENTE);
      if (needsRehash(account.passwordHash)) {
        // Senha certa: aproveita para subir o hash ao custo atual.
        await this.prisma.account.update({
          where: { id: account.id },
          data: { passwordHash: await hashPassword(senha) },
        });
      }
      session = await this.sessions.createForAccount(account);
    } else {
      // Usuários de teste: nome exato (Object.hasOwn barra "constructor" e afins) e a senha comum.
      const senhaComum = sameText(senha, this.env.TEST_USERS_PASSWORD);
      if (Object.hasOwn(PROFILES, usuario)) {
        if (!senhaComum) throw invalido();
        session = await this.sessions.create(usuario, seed);
      } else {
        // Usuário próprio (criado no admin): os bugs atuais do pacote dele; a seed é ignorada.
        const bugs = await this.customUsers.loginBugs(usuario);
        if (!bugs || !senhaComum) throw invalido();
        session = await this.sessions.createForCustomUser(usuario, bugs);
      }
    }
    return this.issue(session, await this.refreshTokens.issue(session.id));
  }

  /** Troca o token de renovação. Reuso fora da tolerância derruba a sessão inteira. */
  async refresh(raw: string | undefined): Promise<IssuedTokens> {
    const recusa = () => new ProblemException(HttpStatus.UNAUTHORIZED, SESSAO_INVALIDA);
    if (!raw) throw recusa();
    const dona = await this.refreshTokens.sessionIdOf(raw);
    if (!dona) throw recusa();
    const tentativa = await this.sessions.countRefreshAttempt(dona);
    // ⚠️ Bug proposital (AUTH_RENOVACAO_INSTAVEL): a 3ª, 6ª, 9ª... tentativa falha sem trocar o token.
    if (
      tentativa &&
      tentativa.attempts % 3 === 0 &&
      isActive(tentativa, "AUTH_RENOVACAO_INSTAVEL", this.env)
    ) {
      throw recusa();
    }
    const result = await this.refreshTokens.rotate(raw);
    if (result.kind === "invalid") throw recusa();
    if (result.kind === "reuse") {
      await this.sessions.revoke(result.sessionId, "reuso_renovacao");
      throw recusa();
    }
    const session = await this.sessions.findAlive(result.sessionId);
    if (!session || !(await this.sessions.checkDeadlines(session))) throw recusa();
    return this.issue(session, result.newRaw);
  }

  /** Encerra a sessão no servidor, se houver uma. Idempotente. */
  async logout(access: string | undefined, refresh: string | undefined): Promise<void> {
    const claims = access ? await this.accessTokens.verify(access) : null;
    const sessionId = claims?.sid ?? (refresh ? await this.refreshTokens.sessionIdOf(refresh) : null);
    if (!sessionId) return;
    const session = await this.sessions.findAlive(sessionId);
    if (!session) return;
    // ⚠️ Bug proposital (AUTH_LOGOUT_NAO_REVOGA): o logout só apaga os cookies.
    if (isActive(session, "AUTH_LOGOUT_NAO_REVOGA", this.env)) return;
    await this.sessions.revoke(session.id, "logout");
  }

  async me(session: TestSession): Promise<MeResponse> {
    const account = session.accountId
      ? await this.prisma.account.findUnique({ where: { id: session.accountId } })
      : null;
    const extras = {
      nome_exibicao: (await this.profile.values(session)).nomeExibicao,
      tem_avatar: await this.profile.hasAvatar(session),
    };
    const fim = new Date(session.startedAt.getTime() + this.env.SESSION_MAX_HOURS * 3600_000);
    return {
      usuario: account
        ? { login: account.email, nome: account.name, tipo: "conta", ...extras }
        : { login: session.username, nome: session.username, tipo: "pre_cadastrado", ...extras },
      sessao: {
        id: session.id,
        inicio: session.startedAt.toISOString(),
        expira_em: fim.toISOString(),
        agora: now(session).toISOString(),
        seed: session.seed,
      },
    };
  }

  private async issue(session: TestSession, refresh: string): Promise<IssuedTokens> {
    const { token, expiresAt } = await this.accessTokens.sign(session);
    return {
      body: { access_token: token, token_type: "Bearer", expira_em: expiresAt.toISOString() },
      access: token,
      refresh,
    };
  }
}
