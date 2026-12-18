import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  AVATAR_MAX_BYTES,
  NOME_EXIBICAO_MIN,
  planIncludes,
  rentalStatus,
  type Profile,
  type UpdateProfile,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { GAMES } from "../catalog/data/games";
import { now } from "../clock/clock";
import { CommerceState } from "../commerce/initial-state";
import { DADOS_INVALIDOS } from "../commerce/cards";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SubscriptionService } from "../subscription/subscription.service";
import { detectImageType } from "./image-type";
import { ProfileState } from "./profile-state";
import {
  ARQUIVO_AUSENTE,
  AVATAR_GRANDE,
  AVATAR_TIPO_INVALIDO,
  NOME_EXIBICAO_INVALIDO,
  SEM_AVATAR,
} from "./rules";

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly state: ProfileState,
    private readonly commerce: CommerceState,
    private readonly subscription: SubscriptionService,
  ) {}

  async get(session: TestSession): Promise<Profile> {
    return this.build(session, await this.state.values(session));
  }

  async update(session: TestSession, body: UpdateProfile): Promise<Profile> {
    let nome: string | undefined;
    if (body.nome_exibicao !== undefined) {
      nome = body.nome_exibicao.trim();
      // ⚠️ Bug proposital (PRF_NOME_UM_CARACTERE): aceita nome de 1 caractere e só de espaços (vira vazio).
      if (nome.length < NOME_EXIBICAO_MIN && !isActive(session, "PRF_NOME_UM_CARACTERE", this.env)) {
        throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [
          { campo: "nome_exibicao", mensagem: NOME_EXIBICAO_INVALIDO },
        ]);
      }
    }
    const pref = body.preferencias ?? {};
    // ⚠️ Bug proposital (PRF_PREFERENCIA_NAO_PERSISTE): `ofertas_email` responde com o valor novo, mas não grava.
    const perdeOfertas =
      pref.ofertas_email !== undefined && isActive(session, "PRF_PREFERENCIA_NAO_PERSISTE", this.env);
    // Grava só os campos enviados: dois PATCH parciais simultâneos não se atropelam.
    const campos = {
      ...(nome !== undefined ? { nomeExibicao: nome } : {}),
      ...(body.bio !== undefined ? { bio: body.bio.trim() } : {}),
      ...(pref.ofertas_email !== undefined && !perdeOfertas ? { ofertasEmail: pref.ofertas_email } : {}),
      ...(pref.avisos !== undefined ? { avisos: pref.avisos } : {}),
      ...(pref.esconder_18 !== undefined ? { esconder18: pref.esconder_18 } : {}),
      ...(pref.perfil_publico !== undefined ? { perfilPublico: pref.perfil_publico } : {}),
    };
    // Um só comando (INSERT ... ON CONFLICT DO UPDATE): a linha nasce com os padrões mais o enviado, ou o
    // UPDATE toca só o enviado. Um reset no meio não deixa um UPDATE sem linha (500).
    const nomePadrao = await this.state.defaultDisplayName(session);
    await this.prisma.sessionProfile.upsert({
      where: { sessionId: session.id },
      create: { sessionId: session.id, nomeExibicao: nomePadrao, ...campos, updatedAt: now(session) },
      update: { ...campos, updatedAt: now(session) },
    });
    const gravado = await this.state.values(session);
    return this.build(session, perdeOfertas ? { ...gravado, ofertasEmail: pref.ofertas_email! } : gravado);
  }

  /** Grava o avatar: tamanho conferido antes do tipo, e o tipo vem da assinatura do conteúdo. */
  async setAvatar(session: TestSession, file?: Express.Multer.File): Promise<Profile> {
    const invalido = (campo: string, mensagem: string) =>
      new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [{ campo, mensagem }]);
    if (!file) throw invalido("arquivo", ARQUIVO_AUSENTE);
    // ⚠️ Bug proposital (PRF_AVATAR_SEM_LIMITE): o limite do avatar vira 5 MB (o documentado é 1 MB).
    const limite = isActive(session, "PRF_AVATAR_SEM_LIMITE", this.env)
      ? 5 * AVATAR_MAX_BYTES
      : AVATAR_MAX_BYTES;
    if (file.size > limite) throw invalido("arquivo", AVATAR_GRANDE);
    const mime = detectImageType(file.buffer);
    if (!mime) throw invalido("arquivo", AVATAR_TIPO_INVALIDO);
    const bytes = new Uint8Array(file.buffer);
    await this.prisma.sessionAvatar.upsert({
      where: { sessionId: session.id },
      create: { sessionId: session.id, mime, bytes, updatedAt: now(session) },
      update: { mime, bytes, updatedAt: now(session) },
    });
    return this.get(session);
  }

  async getAvatar(session: TestSession): Promise<{ mime: string; bytes: Buffer }> {
    const row = await this.prisma.sessionAvatar.findUnique({ where: { sessionId: session.id } });
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, SEM_AVATAR);
    return { mime: row.mime, bytes: Buffer.from(row.bytes) };
  }

  async deleteAvatar(session: TestSession): Promise<void> {
    await this.prisma.sessionAvatar.deleteMany({ where: { sessionId: session.id } });
  }

  private async build(
    session: TestSession,
    v: Awaited<ReturnType<ProfileState["values"]>>,
  ): Promise<Profile> {
    const account = session.accountId
      ? await this.prisma.account.findUnique({ where: { id: session.accountId } })
      : null;
    await this.commerce.ensureInitialized(session);
    return {
      usuario: account ? null : session.username,
      email: account?.email ?? null,
      nome_exibicao: v.nomeExibicao,
      bio: v.bio,
      tem_avatar: await this.state.hasAvatar(session),
      membro_desde: session.startedAt.toISOString(),
      preferencias: {
        ofertas_email: v.ofertasEmail,
        avisos: v.avisos,
        esconder_18: v.esconder18,
        perfil_publico: v.perfilPublico,
      },
      contagem: {
        biblioteca: await this.libraryCount(session),
        lista_desejos: await this.prisma.wishlistItem.count({ where: { sessionId: session.id } }),
        pedidos: await this.prisma.order.count({ where: { sessionId: session.id } }),
      },
    };
  }

  /** Jogos distintos da biblioteca: comprados, alugados com aluguel ativo e os do plano com acesso. */
  private async libraryCount(session: TestSession): Promise<number> {
    const ids = new Set<number>();
    for (const e of await this.commerce.library(session)) ids.add(e.jogo_id);
    const agora = now(session);
    const alugueis = await this.prisma.rental.findMany({ where: { sessionId: session.id } });
    for (const r of alugueis) if (rentalStatus(r, agora) === "ativo") ids.add(r.gameId);
    const { plano, acesso } = await this.subscription.planAccess(session);
    if (plano && acesso) for (const g of GAMES) if (planIncludes(plano, g.planos)) ids.add(g.id);
    return ids.size;
  }
}
