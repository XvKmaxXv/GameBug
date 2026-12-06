import { HttpStatus, Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { WISHLIST_MAX, type WishlistItem } from "@gamebug/shared";
import type { Prisma, TestSession, WishlistItem as Row } from "@prisma/client";
import { isActive } from "../bugs/active";
import { CatalogService, JOGO_NAO_ENCONTRADO, type Vigente } from "../catalog/catalog.service";
import { now } from "../clock/clock";
import { JA_NA_BIBLIOTECA } from "../commerce/cart.service";
import { CommerceState } from "../commerce/initial-state";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { FORA_DA_LISTA, JA_NA_LISTA, LISTA_CHEIA, ORDEM_DIFERENTE } from "./rules";

const reais = (centavos: number) => centavos / 100;
const ORDEM = [{ posicao: "asc" }, { adicionadoEm: "asc" }, { id: "asc" }] as const;

@Injectable()
export class WishlistService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly sandbox: SandboxRegistry,
    private readonly catalog: CatalogService,
    private readonly commerce: CommerceState,
  ) {}

  /** Reset da caixa de areia: apaga os itens e o registro de adições. */
  onModuleInit(): void {
    this.sandbox.register("lista_desejos", async (session) => {
      const where = { sessionId: session.id };
      await this.prisma.$transaction([
        this.prisma.wishlistItem.deleteMany({ where }),
        this.prisma.wishlistAddition.deleteMany({ where }),
      ]);
    });
  }

  private item(
    row: Row,
    posicao: number,
    vigentes: ReadonlyMap<number, Vigente>,
    session: TestSession,
  ): WishlistItem {
    const v = vigentes.get(row.gameId)!;
    // ⚠️ Bug proposital (PRF_PROMO_IGNORADA): a lista mostra o preço cheio, sem a promoção.
    const ignoraPromo = isActive(session, "PRF_PROMO_IGNORADA", this.env);
    const promo = v.emPromocao && !ignoraPromo;
    return {
      jogo_id: row.gameId,
      slug: v.slug,
      nome: v.nome,
      posicao,
      preco: reais(promo ? v.vigenteCentavos : v.precoCentavos),
      preco_original: promo ? reais(v.precoCentavos) : null,
      em_promocao: promo,
      adicionado_em: row.adicionadoEm.toISOString(),
    };
  }

  private async montar(
    session: TestSession,
    rows: readonly Row[],
    vigentes?: ReadonlyMap<number, Vigente>,
  ): Promise<WishlistItem[]> {
    const v = vigentes ?? (await this.catalog.vigentes(session));
    return rows.map((r, i) => this.item(r, i + 1, v, session));
  }

  private async rows(session: TestSession, db: Prisma.TransactionClient = this.prisma): Promise<Row[]> {
    return db.wishlistItem.findMany({ where: { sessionId: session.id }, orderBy: [...ORDEM] });
  }

  async list(session: TestSession): Promise<WishlistItem[]> {
    return this.montar(session, await this.rows(session));
  }

  async add(session: TestSession, jogoId: number): Promise<WishlistItem> {
    await this.commerce.ensureInitialized(session);
    const vigentes = await this.catalog.vigentes(session);
    const row = await this.prisma.$transaction(async (tx) => {
      // Trava a sessão: adições simultâneas não duplicam nem passam do limite.
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      if (!vigentes.has(jogoId)) throw new ProblemException(HttpStatus.NOT_FOUND, JOGO_NAO_ENCONTRADO);
      const where = { sessionId: session.id };
      if (await tx.libraryEntry.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } })) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NA_BIBLIOTECA);
      }
      // ⚠️ Bug proposital (PRF_DESEJO_DUPLICADO): não confere se o jogo já está na lista (o limite vale).
      if (
        !isActive(session, "PRF_DESEJO_DUPLICADO", this.env) &&
        (await tx.wishlistItem.count({ where: { ...where, gameId: jogoId } })) > 0
      ) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NA_LISTA);
      }
      const agg = await tx.wishlistItem.aggregate({ where, _max: { posicao: true }, _count: { _all: true } });
      if (agg._count._all >= WISHLIST_MAX) throw new ProblemException(HttpStatus.CONFLICT, LISTA_CHEIA);
      const at = now(session);
      await tx.wishlistAddition.create({ data: { sessionId: session.id, gameId: jogoId, at } });
      return tx.wishlistItem.create({
        data: {
          sessionId: session.id,
          gameId: jogoId,
          posicao: (agg._max.posicao ?? 0) + 1,
          adicionadoEm: at,
        },
      });
    });
    return this.item(row, row.posicao, vigentes, session);
  }

  async remove(session: TestSession, jogoId: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      const { count } = await tx.wishlistItem.deleteMany({
        where: { sessionId: session.id, gameId: jogoId },
      });
      if (count === 0) throw new ProblemException(HttpStatus.NOT_FOUND, FORA_DA_LISTA);
      // As posições voltam a 1..N.
      const rows = await this.rows(session, tx);
      for (const [i, r] of rows.entries()) {
        if (r.posicao !== i + 1)
          await tx.wishlistItem.update({ where: { id: r.id }, data: { posicao: i + 1 } });
      }
    });
  }

  async reorder(session: TestSession, jogoIds: readonly number[]): Promise<WishlistItem[]> {
    const vigentes = await this.catalog.vigentes(session);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      const atuais = await this.rows(session, tx);
      // Compara como multiconjunto: mesmos jogos, cada um o mesmo número de vezes.
      const contagem = new Map<number, number>();
      for (const r of atuais) contagem.set(r.gameId, (contagem.get(r.gameId) ?? 0) + 1);
      for (const id of jogoIds) contagem.set(id, (contagem.get(id) ?? 0) - 1);
      if (jogoIds.length !== atuais.length || [...contagem.values()].some((n) => n !== 0)) {
        throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
          { campo: "jogo_ids", mensagem: ORDEM_DIFERENTE },
        ]);
      }
      // As linhas do mesmo jogo mantêm a ordem relativa.
      const porJogo = new Map<number, Row[]>();
      for (const r of atuais) porJogo.set(r.gameId, [...(porJogo.get(r.gameId) ?? []), r]);
      const novas = jogoIds.map((id) => porJogo.get(id)!.shift()!);
      // ⚠️ Bug proposital (PRF_ORDEM_NAO_SALVA): se o 1º jogo mudou, responde a nova ordem sem gravar.
      if (isActive(session, "PRF_ORDEM_NAO_SALVA", this.env) && novas[0]?.id !== atuais[0]?.id) {
        return this.montar(session, novas, vigentes);
      }
      for (const [i, r] of novas.entries()) {
        if (r.posicao !== i + 1)
          await tx.wishlistItem.update({ where: { id: r.id }, data: { posicao: i + 1 } });
      }
      return this.montar(session, await this.rows(session, tx), vigentes);
    });
  }
}
