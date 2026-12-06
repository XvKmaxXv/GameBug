import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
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
import { ProfileState } from "./profile-state";
import { NOME_EXIBICAO_INVALIDO } from "./rules";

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
    const atual = await this.state.values(session);
    let nome = atual.nomeExibicao;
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
    const pedido = {
      ofertasEmail: pref.ofertas_email ?? atual.ofertasEmail,
      avisos: pref.avisos ?? atual.avisos,
      esconder18: pref.esconder_18 ?? atual.esconder18,
      perfilPublico: pref.perfil_publico ?? atual.perfilPublico,
    };
    // ⚠️ Bug proposital (PRF_PREFERENCIA_NAO_PERSISTE): `ofertas_email` responde com o valor novo, mas não grava.
    const grava =
      pref.ofertas_email !== undefined && isActive(session, "PRF_PREFERENCIA_NAO_PERSISTE", this.env)
        ? { ...pedido, ofertasEmail: atual.ofertasEmail }
        : pedido;
    const dados = {
      nomeExibicao: nome,
      bio: body.bio !== undefined ? body.bio.trim() : atual.bio,
      ...grava,
      updatedAt: now(session),
    };
    await this.prisma.sessionProfile.upsert({
      where: { sessionId: session.id },
      create: { sessionId: session.id, ...dados },
      update: dados,
    });
    return this.build(session, { ...atual, ...dados, ofertasEmail: pedido.ofertasEmail });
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
