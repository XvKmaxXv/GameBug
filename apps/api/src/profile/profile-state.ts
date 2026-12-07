import { Injectable, type OnModuleInit } from "@nestjs/common";
import { NOME_EXIBICAO_MAX } from "@gamebug/shared";
import type { Prisma, TestSession } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";

/** Os valores do perfil de uma sessão (a linha gravada ou os padrões). */
export interface ProfileValues {
  readonly nomeExibicao: string;
  readonly bio: string;
  readonly ofertasEmail: boolean;
  readonly avisos: boolean;
  readonly esconder18: boolean;
  readonly perfilPublico: boolean;
}

export const PROFILE_DEFAULTS = {
  bio: "",
  ofertasEmail: false,
  avisos: true,
  esconder18: false,
  perfilPublico: false,
} as const;

/**
 * Estado do perfil na caixa de areia, num módulo próprio: o catálogo (esconder 18+) e a autenticação
 * (nome de exibição no `me`) usam, sem dependência circular com o módulo do perfil.
 */
@Injectable()
export class ProfileState implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sandbox: SandboxRegistry,
  ) {}

  /** Reset da caixa de areia: apaga o perfil e o avatar; a próxima leitura volta aos padrões. */
  onModuleInit(): void {
    this.sandbox.register("perfil", async (session) => {
      const where = { sessionId: session.id };
      await this.prisma.$transaction([
        this.prisma.sessionProfile.deleteMany({ where }),
        this.prisma.sessionAvatar.deleteMany({ where }),
      ]);
    });
  }

  /** Nome de usuário (teste) ou os 40 primeiros caracteres do nome do cadastro. */
  async defaultDisplayName(
    session: TestSession,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<string> {
    if (session.accountId === null) return session.username;
    const account = await db.account.findUnique({ where: { id: session.accountId } });
    return (account?.name ?? session.username).trim().slice(0, NOME_EXIBICAO_MAX).trim();
  }

  /** A linha gravada ou os padrões, sem gravar nada. */
  async values(session: TestSession, db: Prisma.TransactionClient = this.prisma): Promise<ProfileValues> {
    const row = await db.sessionProfile.findUnique({ where: { sessionId: session.id } });
    if (row) {
      return {
        nomeExibicao: row.nomeExibicao,
        bio: row.bio,
        ofertasEmail: row.ofertasEmail,
        avisos: row.avisos,
        esconder18: row.esconder18,
        perfilPublico: row.perfilPublico,
      };
    }
    return { nomeExibicao: await this.defaultDisplayName(session, db), ...PROFILE_DEFAULTS };
  }

  async hasAvatar(session: TestSession): Promise<boolean> {
    return (await this.prisma.sessionAvatar.count({ where: { sessionId: session.id } })) > 0;
  }

  /** Se a sessão escondeu os jogos 18+ (false sem login). */
  async hides18(session: TestSession | undefined): Promise<boolean> {
    if (!session) return false;
    const row = await this.prisma.sessionProfile.findUnique({
      where: { sessionId: session.id },
      select: { esconder18: true },
    });
    return row?.esconder18 ?? false;
  }
}
