import { HttpStatus, Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { CreateReview, Review, ReviewsPage } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { now } from "../clock/clock";
import { compararNumero } from "../common/numero";
import { ProblemException } from "../common/problem-details.filter";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { CatalogService } from "./catalog.service";

export const JA_AVALIOU = "Você já avaliou este jogo.";

@Injectable()
export class ReviewsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly catalog: CatalogService,
    private readonly sandbox: SandboxRegistry,
  ) {}

  /** Reset da caixa de areia: apaga as avaliações da sessão e zera os contadores dos bugs intermitentes. */
  onModuleInit(): void {
    this.sandbox.register("avaliacoes", async (session) => {
      await this.prisma.sessionReview.deleteMany({ where: { sessionId: session.id } });
      await this.prisma.testSession.update({
        where: { id: session.id },
        data: { catalogListCalls: 0, reviewsCreated: 0 },
      });
    });
  }

  async list(
    idOrSlug: string,
    pagina: number,
    tamanho: number,
    session: TestSession | undefined,
  ): Promise<ReviewsPage> {
    const id = await this.catalog.resolveId(idOrSlug);
    // ⚠️ Bug proposital (CAT_AVALIACOES_LENTAS): as avaliações demoram 6 s.
    if (session && isActive(session, "CAT_AVALIACOES_LENTAS", this.env)) await this.sleep(6000);

    const fixas = await this.prisma.fixedReview.findMany({ where: { gameId: id } });
    const daSessao = session
      ? await this.prisma.sessionReview.findMany({ where: { gameId: id, sessionId: session.id } })
      : [];
    const todas: (Review & { ordem: number })[] = [
      ...daSessao.map((r) => ({
        id: r.id,
        autor: r.autor,
        nota: r.nota,
        comentario: r.comentario,
        data: r.createdAt.toISOString(),
        da_sessao: true,
        ordem: r.createdAt.getTime(),
      })),
      ...fixas.map((r) => ({
        id: `fixa-${r.id}`,
        autor: r.autor,
        nota: r.nota,
        comentario: r.comentario,
        data: r.data.toISOString(),
        da_sessao: false,
        ordem: r.data.getTime(),
      })),
    ].sort(
      // Empate na data: as da sessão primeiro (como antes: o uuid vinha antes de "fixa-" no texto); entre as
      // fixas, o id em ordem numérica (fixa-9 antes de fixa-10).
      (a, b) => b.ordem - a.ordem || Number(b.da_sessao) - Number(a.da_sessao) || compararNumero(a.id, b.id),
    );

    const inicio = (pagina - 1) * tamanho;
    return {
      itens: todas.slice(inicio, inicio + tamanho).map(({ ordem: _ordem, ...r }) => r),
      pagina,
      tamanho,
      total: todas.length,
      total_paginas: Math.ceil(todas.length / tamanho),
    };
  }

  async create(idOrSlug: string, body: CreateReview, session: TestSession): Promise<Review> {
    const id = await this.catalog.resolveId(idOrSlug);
    const account = session.accountId
      ? await this.prisma.account.findUnique({ where: { id: session.accountId } })
      : null;
    // Conferir e gravar com a linha da sessão travada: duas avaliações ao mesmo tempo não passam juntas pela conferência.
    const criada = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      if (await tx.sessionReview.findFirst({ where: { sessionId: session.id, gameId: id } })) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_AVALIOU);
      }
      const data = {
        sessionId: session.id,
        gameId: id,
        autor: account?.name ?? session.username,
        nota: body.nota,
        comentario: body.comentario,
        createdAt: now(session),
      };
      const row = await tx.sessionReview.create({ data });

      const rows = await tx.$queryRaw<{ reviews_created: number }[]>`
        UPDATE test_sessions SET reviews_created = reviews_created + 1
        WHERE id = ${session.id}::uuid RETURNING reviews_created`;
      // ⚠️ Bug proposital (CAT_AVALIACAO_DUPLICADA): a 2ª, 4ª... avaliação criada é gravada duas vezes.
      if (
        (rows[0]?.reviews_created ?? 0) % 2 === 0 &&
        isActive(session, "CAT_AVALIACAO_DUPLICADA", this.env)
      ) {
        await tx.sessionReview.create({ data });
      }
      return row;
    });

    return {
      id: criada.id,
      autor: criada.autor,
      nota: criada.nota,
      comentario: criada.comentario,
      data: criada.createdAt.toISOString(),
      da_sessao: true,
    };
  }
}
