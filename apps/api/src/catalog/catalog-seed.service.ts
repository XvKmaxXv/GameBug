import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { GAMES } from "./data/games";
import { GENRES } from "./data/genres";
import { PLATFORMS } from "./data/platforms";
import { FIXED_REVIEWS } from "./data/reviews";

/**
 * Minúsculas, sem acentos e com os espaços seguidos juntados num só: base da busca "sem diferenciar maiúsculas
 * nem acentos".
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Carrega o catálogo fixo no banco na subida da API. Idempotente: pode rodar quantas vezes for preciso. */
@Injectable()
export class CatalogSeedService implements OnModuleInit {
  private readonly logger = new Logger("Catálogo");

  constructor(private readonly prisma: PrismaService) {}

  /** Com o banco fora do ar, a API sobe mesmo assim (o /api/health mostra "degraded"); o erro fica no log. */
  async onModuleInit(): Promise<void> {
    try {
      await this.load();
    } catch (e) {
      this.logger.error(`Não foi possível carregar o catálogo: ${String(e)}`);
    }
  }

  async load(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      for (const g of GENRES) {
        await tx.genre.upsert({ where: { id: g.id }, create: { ...g }, update: { nome: g.nome } });
      }
      for (const p of PLATFORMS) {
        await tx.platform.upsert({ where: { id: p.id }, create: { ...p }, update: { nome: p.nome } });
      }
      for (const g of GAMES) {
        const data = {
          slug: g.slug,
          nome: g.nome,
          classificacao: g.classificacao,
          precoCentavos: g.precoCentavos,
          aluguel3Centavos: g.aluguelCentavos.d3,
          aluguel7Centavos: g.aluguelCentavos.d7,
          aluguel14Centavos: g.aluguelCentavos.d14,
          planos: [...g.planos],
          lancamento: new Date(g.lancamento),
          descricao: g.descricao,
          promoPrecoCentavos: g.promo?.precoCentavos ?? null,
          promoDias: g.promo?.dias ?? null,
          destaque: g.destaque,
          // Nome e descrição separados por uma quebra de linha, que a busca normalizada nunca contém: um
          // trecho que começa no nome e termina na descrição não casa.
          searchText: `${normalizeText(g.nome)}\n${normalizeText(g.descricao)}`,
        };
        await tx.game.upsert({ where: { id: g.id }, create: { id: g.id, ...data }, update: data });
      }
      await tx.gameGenre.deleteMany({});
      await tx.gameGenre.createMany({
        data: GAMES.flatMap((g) => g.generos.map((genreId) => ({ gameId: g.id, genreId }))),
      });
      await tx.gamePlatform.deleteMany({});
      await tx.gamePlatform.createMany({
        data: GAMES.flatMap((g) => g.plataformas.map((platformId) => ({ gameId: g.id, platformId }))),
      });
      await tx.fixedReview.deleteMany({});
      await tx.fixedReview.createMany({
        data: FIXED_REVIEWS.map((r, i) => ({ id: i + 1, ...r, data: new Date(r.data) })),
      });
    });
  }
}
