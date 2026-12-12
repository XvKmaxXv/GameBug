import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  planIncludes,
  rentalStatus,
  type GameDetail,
  type GamesPage,
  type GamesQuery,
  type GameSummary,
  type Home,
} from "@gamebug/shared";
import type { Prisma, TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { now } from "../clock/clock";
import { CommerceState } from "../commerce/initial-state";
import { ProblemException } from "../common/problem-details.filter";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { ProfileState } from "../profile/profile-state";
import { SubscriptionService } from "../subscription/subscription.service";
import { normalizeText } from "./catalog-seed.service";
import { promoEndsAt } from "./promo";
import { GENRES } from "./data/genres";
import { PLATFORMS } from "./data/platforms";

export const JOGO_NAO_ENCONTRADO = "Jogo não encontrado.";
export const LISTA_INDISPONIVEL = "Não foi possível carregar os jogos agora. Tente novamente.";

/** Preço de um jogo no relógio da sessão, para o carrinho. Centavos. */
export interface Vigente {
  readonly slug: string;
  readonly nome: string;
  readonly precoCentavos: number;
  readonly promoPrecoCentavos: number | null;
  readonly vigenteCentavos: number;
  readonly emPromocao: boolean;
  /** Preço de aluguel por período (sem promoção). */
  readonly aluguelCentavos: { readonly 3: number; readonly 7: number; readonly 14: number };
}

type GameRow = Prisma.GameGetPayload<{ include: { genres: true; platforms: true; fixedReviews: true } }>;

/** Um jogo com os valores que dependem da sessão já calculados (preço vigente e nota). */
interface Visto {
  readonly row: GameRow;
  readonly emPromocao: boolean;
  readonly terminaEm: Date | null;
  readonly vigenteCentavos: number;
  readonly nota: number | null;
  readonly totalAvaliacoes: number;
}

const genreNome = new Map<string, string>(GENRES.map((g) => [g.id, g.nome]));
const platformNome = new Map<string, string>(PLATFORMS.map((p) => [p.id, p.nome]));
const reais = (centavos: number) => centavos / 100;
const porNome = (a: Visto, b: Visto) =>
  a.row.nome.localeCompare(b.row.nome, "pt-BR", { sensitivity: "base" });

@Injectable()
export class CatalogService {
  private cache: GameRow[] | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly commerce: CommerceState,
    private readonly subscription: SubscriptionService,
    private readonly profile: ProfileState,
  ) {}

  /** Os 40 jogos fixos, lidos do banco uma vez e mantidos em memória. */
  private async games(): Promise<GameRow[]> {
    this.cache ??= await this.prisma.game.findMany({
      include: { genres: true, platforms: true, fixedReviews: true },
      orderBy: { id: "asc" },
    });
    return this.cache;
  }

  /** Preço vigente (promoção no relógio da sessão; sempre ativa sem login) e nota (fixas + da sessão). */
  private async ver(session: TestSession | undefined): Promise<Visto[]> {
    const daSessao = session
      ? await this.prisma.sessionReview.groupBy({
          by: ["gameId"],
          where: { sessionId: session.id },
          _sum: { nota: true },
          _count: { _all: true },
        })
      : [];
    const extra = new Map(daSessao.map((r) => [r.gameId, { soma: r._sum.nota ?? 0, n: r._count._all }]));
    const agora = session ? now(session).getTime() : null;
    return (await this.games()).map((row) => {
      let emPromocao = false;
      let terminaEm: Date | null = null;
      if (row.promoPrecoCentavos !== null && row.promoDias !== null) {
        if (!session || agora === null) emPromocao = true;
        else {
          const fim = promoEndsAt(session.startedAt, row.promoDias).getTime();
          emPromocao = agora < fim;
          terminaEm = emPromocao ? new Date(fim) : null;
        }
      }
      const e = extra.get(row.id) ?? { soma: 0, n: 0 };
      const total = row.fixedReviews.length + e.n;
      const soma = row.fixedReviews.reduce((s, r) => s + r.nota, 0) + e.soma;
      return {
        row,
        emPromocao,
        terminaEm,
        vigenteCentavos: emPromocao ? row.promoPrecoCentavos! : row.precoCentavos,
        nota: total === 0 ? null : Math.round((soma / total) * 10) / 10,
        totalAvaliacoes: total,
      };
    });
  }

  /** Preço vigente de cada jogo (por id) no relógio da sessão. */
  async vigentes(session: TestSession): Promise<Map<number, Vigente>> {
    return new Map(
      (await this.ver(session)).map((v) => [
        v.row.id,
        {
          slug: v.row.slug,
          nome: v.row.nome,
          precoCentavos: v.row.precoCentavos,
          promoPrecoCentavos: v.row.promoPrecoCentavos,
          vigenteCentavos: v.vigenteCentavos,
          emPromocao: v.emPromocao,
          aluguelCentavos: {
            3: v.row.aluguel3Centavos,
            7: v.row.aluguel7Centavos,
            14: v.row.aluguel14Centavos,
          },
        },
      ]),
    );
  }

  async list(query: GamesQuery, session: TestSession | undefined): Promise<GamesPage> {
    const bug = (code: Parameters<typeof isActive>[1]) => !!session && isActive(session, code, this.env);

    if (session) {
      const rows = await this.prisma.$queryRaw<{ catalog_list_calls: number }[]>`
        UPDATE test_sessions SET catalog_list_calls = catalog_list_calls + 1
        WHERE id = ${session.id}::uuid RETURNING catalog_list_calls`;
      // ⚠️ Bug proposital (CAT_LISTA_FALHA_INTERMITENTE): a 3ª, 6ª, 9ª... listagem falha.
      if (bug("CAT_LISTA_FALHA_INTERMITENTE") && (rows[0]?.catalog_list_calls ?? 0) % 3 === 0) {
        throw new ProblemException(HttpStatus.SERVICE_UNAVAILABLE, LISTA_INDISPONIVEL);
      }
    }

    const busca = query.busca ? normalizeText(query.busca) : "";
    // ⚠️ Bug proposital (CAT_BUSCA_LENTA): a busca demora 4 s.
    if (busca && bug("CAT_BUSCA_LENTA")) await this.sleep(4000);

    const exclusivo = bug("CAT_FILTRO_PRECO_EXCLUSIVO");
    const generos = query.genero ? new Set<string>(query.genero) : null;
    const max = query.preco_max === undefined ? null : Math.round(query.preco_max * 100);
    const esconde18 = await this.profile.hides18(session);
    const filtrados = (await this.ver(session)).filter(
      (v) =>
        (!esconde18 || v.row.classificacao !== "18") &&
        (!busca || v.row.searchText.includes(busca)) &&
        (!generos || v.row.genres.some((g) => generos.has(g.genreId))) &&
        (!query.plataforma || v.row.platforms.some((p) => p.platformId === query.plataforma)) &&
        (!query.plano || v.row.planos.includes(query.plano)) &&
        // ⚠️ Bug proposital (CAT_FILTRO_PRECO_EXCLUSIVO): "menor que" em vez de "menor ou igual".
        (max === null || (exclusivo ? v.vigenteCentavos < max : v.vigenteCentavos <= max)),
    );

    const desempateInvertido = query.ordem === "nota" && bug("CAT_ORDEM_NOTA_DESEMPATE");
    const nomeNoDesempate = (a: Visto, b: Visto) => (desempateInvertido ? -porNome(a, b) : porNome(a, b));
    const criterio = this.criterio(query.ordem, busca);
    const ordenados = [...filtrados].sort((a, b) => criterio(a, b) || nomeNoDesempate(a, b));

    const realTotal = ordenados.length;
    // ⚠️ Bug proposital (CAT_TOTAL_ERRADO): o total vem com 1 a menos (nunca negativo).
    const total = bug("CAT_TOTAL_ERRADO") ? Math.max(0, realTotal - 1) : realTotal;
    const inicio = (query.pagina - 1) * query.tamanho;
    return {
      itens: ordenados.slice(inicio, inicio + query.tamanho).map((v) => this.resumo(v)),
      pagina: query.pagina,
      tamanho: query.tamanho,
      total,
      total_paginas: Math.ceil(total / query.tamanho),
    };
  }

  /** Só o id do jogo (pelo id numérico ou slug), sem valores da sessão; 404 se não existe. */
  async resolveId(idOrSlug: string): Promise<number> {
    const games = await this.games();
    const row = /^\d+$/.test(idOrSlug)
      ? games.find((g) => g.id === Number(idOrSlug))
      : games.find((g) => g.slug === idOrSlug);
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, JOGO_NAO_ENCONTRADO);
    return row.id;
  }

  async detail(idOrSlug: string, session: TestSession | undefined): Promise<GameDetail> {
    const vistos = await this.ver(session);
    const v = /^\d+$/.test(idOrSlug)
      ? vistos.find((x) => x.row.id === Number(idOrSlug))
      : vistos.find((x) => x.row.slug === idOrSlug);
    if (!v) throw new ProblemException(HttpStatus.NOT_FOUND, JOGO_NAO_ENCONTRADO);
    return {
      ...this.resumo(v),
      descricao: v.row.descricao,
      lancamento: v.row.lancamento.toISOString(),
      aluguel: {
        dias_3: reais(v.row.aluguel3Centavos),
        dias_7: reais(v.row.aluguel7Centavos),
        dias_14: reais(v.row.aluguel14Centavos),
      },
      planos: v.row.planos as GameDetail["planos"],
      promocao_termina_em: v.terminaEm?.toISOString() ?? null,
      destaque: v.row.destaque,
      na_biblioteca: await this.naBiblioteca(v.row.id, session),
      na_lista_desejos: session
        ? (await this.prisma.wishlistItem.count({ where: { sessionId: session.id, gameId: v.row.id } })) > 0
        : false,
      incluso_na_assinatura: await this.inclusoNaAssinatura(v.row.planos, session),
      aluguel_atual: await this.aluguelAtual(v.row.id, session),
    };
  }

  /** Com login, o aluguel `ativo` ou `agendado` do jogo (ou null). */
  private async aluguelAtual(
    gameId: number,
    session: TestSession | undefined,
  ): Promise<GameDetail["aluguel_atual"]> {
    if (!session) return null;
    await this.commerce.ensureInitialized(session);
    const agora = now(session);
    const rows = await this.prisma.rental.findMany({
      where: { sessionId: session.id, gameId },
      orderBy: [{ comecaEm: "asc" }, { id: "asc" }],
    });
    const abertos = rows
      .map((r) => ({ r, status: rentalStatus(r, agora) }))
      .filter(
        (x): x is { r: (typeof rows)[number]; status: "ativo" | "agendado" } =>
          x.status === "ativo" || x.status === "agendado",
      );
    // Prefere o ativo; senão o agendado que começa primeiro.
    const escolhido = abertos.find((x) => x.status === "ativo") ?? abertos[0];
    if (escolhido) {
      return { id: escolhido.r.id, status: escolhido.status, vence_em: escolhido.r.venceEm.toISOString() };
    }
    return null;
  }

  /** Com login, se a assinatura da sessão dá acesso ao jogo (o plano dela inclui o jogo). */
  private async inclusoNaAssinatura(planos: string[], session: TestSession | undefined): Promise<boolean> {
    if (!session) return false;
    const { plano, acesso } = await this.subscription.planAccess(session);
    return acesso && plano !== null && planIncludes(plano, planos as GameDetail["planos"]);
  }

  /** Com login, se o jogo está na biblioteca da sessão (cria o estado inicial da compra, se faltar). */
  private async naBiblioteca(gameId: number, session: TestSession | undefined): Promise<boolean> {
    if (!session) return false;
    // ⚠️ Bug proposital (CHK_ACEITA_JOGO_COMPRADO): o detalhe nunca diz que o jogo já foi comprado.
    if (isActive(session, "CHK_ACEITA_JOGO_COMPRADO", this.env)) return false;
    await this.commerce.ensureInitialized(session);
    const entry = await this.prisma.libraryEntry.findUnique({
      where: { sessionId_gameId: { sessionId: session.id, gameId } },
    });
    return entry !== null;
  }

  /** Home: não passa pela listagem (não conta para a listagem intermitente nem sofre os bugs dela). */
  async home(session: TestSession | undefined): Promise<Home> {
    const esconde18 = await this.profile.hides18(session);
    const vistos = (await this.ver(session)).filter((v) => !esconde18 || v.row.classificacao !== "18");
    const nota = this.criterio("nota", "");
    return {
      destaques: vistos
        .filter((v) => v.row.destaque)
        .sort(porNome)
        .map((v) => this.resumo(v)),
      em_promocao: vistos
        .filter((v) => v.emPromocao)
        .sort((a, b) => a.vigenteCentavos - b.vigenteCentavos || porNome(a, b))
        .map((v) => this.resumo(v)),
      mais_bem_avaliados: [...vistos]
        .sort((a, b) => nota(a, b) || porNome(a, b))
        .slice(0, 6)
        .map((v) => this.resumo(v)),
    };
  }

  /** Critério principal de cada ordem; o desempate por nome é aplicado por quem chama. */
  private criterio(ordem: GamesQuery["ordem"], busca: string): (a: Visto, b: Visto) => number {
    switch (ordem) {
      case "menor_preco":
        return (a, b) => a.vigenteCentavos - b.vigenteCentavos;
      case "maior_preco":
        return (a, b) => b.vigenteCentavos - a.vigenteCentavos;
      case "nota":
        // Sem avaliação vai para o fim; compara a nota arredondada (a mesma da tela).
        return (a, b) => (b.nota ?? -1) - (a.nota ?? -1);
      case "lancamento":
        return (a, b) => b.row.lancamento.getTime() - a.row.lancamento.getTime();
      case "nome":
        return () => 0;
      case "relevancia":
        return busca
          ? (a, b) =>
              Number(normalizeText(b.row.nome).includes(busca)) -
              Number(normalizeText(a.row.nome).includes(busca))
          : (a, b) => Number(b.row.destaque) - Number(a.row.destaque);
    }
  }

  private resumo(v: Visto): GameSummary {
    return {
      id: v.row.id,
      slug: v.row.slug,
      nome: v.row.nome,
      generos: v.row.genres.map((g) => ({ id: g.genreId, nome: genreNome.get(g.genreId) ?? g.genreId })),
      plataformas: v.row.platforms.map((p) => ({
        id: p.platformId,
        nome: platformNome.get(p.platformId) ?? p.platformId,
      })),
      classificacao: v.row.classificacao as GameSummary["classificacao"],
      preco: reais(v.row.precoCentavos),
      preco_promocional: v.row.promoPrecoCentavos === null ? null : reais(v.row.promoPrecoCentavos),
      em_promocao: v.emPromocao,
      nota: v.nota,
      total_avaliacoes: v.totalAvaliacoes,
    };
  }
}
