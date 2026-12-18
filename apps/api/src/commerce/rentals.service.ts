// ⚠️ Os ramos RNT_VENCE_DIA_ANTES, RNT_VIRADA_UTC, RNT_RENOVA_DE_HOJE e SUB_RECUSA_MANTEM_ACESSO são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  type Cart,
  type PlayResponse,
  type Rental,
  addDays,
  brasiliaDay,
  brasiliaMidnight,
  cheapestPlanFor,
  daysLeft,
  planIncludes,
  rentalStatus,
} from "@gamebug/shared";
import type {
  Game,
  Order,
  OrderItem,
  Prisma,
  Rental as RentalRow,
  RentalOrder,
  TestSession,
} from "@prisma/client";
import { isActive } from "../bugs/active";
import { GAMES } from "../catalog/data/games";
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { CartService } from "./cart.service";
import { CommerceState } from "./initial-state";
import { diasDeSoma, vencimentoDoDia } from "./rental-expiry";
import {
  ALUGUEL_EXPIRADO,
  ALUGUEL_EXPIROU_JOGAR,
  ALUGUEL_NAO_ENCONTRADO,
  aluguelComecaEm,
  SEM_ACESSO,
} from "./rental-rules";
import { SLEEP, type Sleep } from "../common/sleep";
import { ACESSO_PENDENTE, ASSINE_BASICO, ASSINE_PREMIUM, JOGO_DO_PREMIUM } from "../subscription/rules";
import { SubscriptionService } from "../subscription/subscription.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RentalWithRelations = RentalRow & {
  game: Game;
  rentalOrders: (RentalOrder & { order: Order })[];
};

/** Aluguel no formato da API, com o status e os dias restantes vistos de `agora` (relógio da sessão). */
export function toRental(rental: RentalWithRelations, agora: Date): Rental {
  const status = rentalStatus(rental, agora);
  const pedidos = [...rental.rentalOrders].sort(
    (a, b) => a.order.createdAt.getTime() - b.order.createdAt.getTime(),
  );
  return {
    id: rental.id,
    jogo_id: rental.gameId,
    slug: rental.game.slug,
    nome: rental.game.nome,
    status,
    inicio: rental.inicio,
    ultimo_dia: addDays(brasiliaDay(rental.venceEm), -1),
    comeca_em: rental.comecaEm.toISOString(),
    vence_em: rental.venceEm.toISOString(),
    dias_restantes: status === "ativo" ? daysLeft(rental.venceEm, agora) : 0,
    encerrado_em: rental.encerradoEm?.toISOString() ?? null,
    pedidos: pedidos.map((p) => ({
      id: p.orderId,
      numero: p.order.numero,
      tipo: p.tipo as "aluguel" | "renovacao",
      dias: p.dias,
    })),
  };
}

const GRUPO = { ativo: 0, agendado: 1, expirado: 2, encerrado: 3 } as const;

@Injectable()
export class RentalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cart: CartService,
    private readonly state: CommerceState,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly subscription: SubscriptionService,
  ) {}

  /**
   * Confere as renovações de um conjunto de itens (dentro da transação que trava a sessão): o aluguel
   * não pode ter expirado nem ter sido encerrado (409) e, com `limite`, o último dia não passa de hoje + 60.
   */
  async validarRenovacoes(
    tx: Prisma.TransactionClient,
    session: TestSession,
    itens: readonly { readonly rentalId: string | null; readonly dias: number | null }[],
    agora: Date,
    limite: boolean,
  ): Promise<void> {
    for (const i of itens) {
      if (!i.rentalId || i.dias === null) continue;
      const rental = await tx.rental.findUnique({ where: { id: i.rentalId } });
      const status = rental ? rentalStatus(rental, agora) : "expirado";
      if (!rental || status === "expirado" || status === "encerrado") {
        throw new ProblemException(HttpStatus.CONFLICT, ALUGUEL_EXPIRADO);
      }
      if (limite) this.cart.conferirLimiteRenovacao(session, rental.venceEm, i.dias);
    }
  }

  /**
   * Efeitos nos aluguéis de um pedido que ficou pago: aluguel novo cria o `Rental`; renovação estende o
   * vencimento; a compra de um jogo encerra o aluguel ativo ou agendado dele. Na duplicata
   * (`duplicataDe` = pedido original, CHK_PAGAMENTO_DUPLICADO) nada se aplica de novo: o pedido só ganha o `RentalOrder`.
   */
  async applyPaid(
    tx: Prisma.TransactionClient,
    session: TestSession,
    order: { readonly id: string },
    itens: readonly OrderItem[],
    agora: Date,
    duplicataDe?: string,
  ): Promise<void> {
    const hoje = brasiliaDay(agora);
    for (const i of itens) {
      if (i.tipo === "compra") {
        if (duplicataDe) continue;
        const abertos = await tx.rental.findMany({
          where: { sessionId: session.id, gameId: i.gameId, encerradoEm: null },
        });
        const ids = abertos
          .filter((r) => ["ativo", "agendado"].includes(rentalStatus(r, agora)))
          .map((r) => r.id);
        if (ids.length > 0)
          await tx.rental.updateMany({ where: { id: { in: ids } }, data: { encerradoEm: agora } });
        continue;
      }
      const dias = i.dias!;
      if (duplicataDe) {
        const original = i.rentalId
          ? await tx.rentalOrder.findFirst({ where: { rentalId: i.rentalId, orderId: duplicataDe } })
          : null;
        if (original) {
          await tx.rentalOrder.create({
            data: { rentalId: original.rentalId, orderId: order.id, tipo: original.tipo, dias },
          });
        }
        continue;
      }
      if (i.rentalId) {
        // Renovação: soma dias de calendário ao vencimento atual.
        const rental = await tx.rental.findUniqueOrThrow({ where: { id: i.rentalId } });
        // ⚠️ Bug proposital (RNT_RENOVA_DE_HOJE): a renovação parte de hoje, não do vencimento atual.
        const base = isActive(session, "RNT_RENOVA_DE_HOJE", this.env)
          ? hoje
          : addDays(brasiliaDay(new Date(rental.venceEm.getTime() - 1)), 1);
        await tx.rental.update({
          where: { id: rental.id },
          data: {
            venceEm: vencimentoDoDia(session, this.env, addDays(base, diasDeSoma(session, this.env, dias))),
          },
        });
        await tx.rentalOrder.create({
          data: { rentalId: rental.id, orderId: order.id, tipo: "renovacao", dias },
        });
        continue;
      }
      // Aluguel novo. Início de hoje (ou, no Pix que atravessou a meia-noite / sob o bug, de antes): começa agora.
      const inicio = i.inicio!;
      const comecaEm = inicio > hoje ? brasiliaMidnight(inicio) : agora;
      const rental = await tx.rental.create({
        data: {
          sessionId: session.id,
          gameId: i.gameId,
          inicio,
          comecaEm,
          venceEm: vencimentoDoDia(session, this.env, addDays(inicio, diasDeSoma(session, this.env, dias))),
        },
      });
      await tx.orderItem.update({ where: { id: i.id }, data: { rentalId: rental.id } });
      await tx.rentalOrder.create({
        data: { rentalId: rental.id, orderId: order.id, tipo: "aluguel", dias },
      });
    }
  }

  /**
   * Aluguéis da sessão: ativos (vence primeiro o mais próximo), agendados (início mais próximo), expirados e encerrados.
   * `rotaRentals`: só o GET /api/rentals passa `true` (a biblioteca também usa a lista), e só nele valem
   * RNT_LISTA_LENTA e RNT_DIAS_RESTANTES_NEGATIVO.
   */
  async list(session: TestSession, rotaRentals = false): Promise<Rental[]> {
    await this.state.ensureInitialized(session);
    // ⚠️ Bug proposital (RNT_LISTA_LENTA): GET /api/rentals demora 6 s.
    if (rotaRentals && isActive(session, "RNT_LISTA_LENTA", this.env)) await this.sleep(6000);
    const agora = now(session);
    const negativo = rotaRentals;
    const rows = await this.prisma.rental.findMany({
      where: { sessionId: session.id },
      include: { game: true, rentalOrders: { include: { order: true } } },
    });
    return rows
      .map((r) => this.exibir(session, toRental(r, agora), r.venceEm, agora, negativo))
      .sort(
        (a, b) =>
          GRUPO[a.status] - GRUPO[b.status] ||
          (a.status === "expirado" || a.status === "encerrado"
            ? Date.parse(b.vence_em) - Date.parse(a.vence_em)
            : a.status === "agendado"
              ? Date.parse(a.comeca_em) - Date.parse(b.comeca_em)
              : Date.parse(a.vence_em) - Date.parse(b.vence_em)) ||
          a.jogo_id - b.jogo_id,
      );
  }

  /** Aplica o desvio de dias restantes (só na rota GET /api/rentals, `negativo`). */
  private exibir(
    session: TestSession,
    rental: Rental,
    venceEm: Date,
    agora: Date,
    negativo: boolean,
  ): Rental {
    // ⚠️ Bug proposital (RNT_DIAS_RESTANTES_NEGATIVO): aluguel expirado mostra os dias restantes sem zerar.
    if (
      negativo &&
      rental.status === "expirado" &&
      isActive(session, "RNT_DIAS_RESTANTES_NEGATIVO", this.env)
    ) {
      return { ...rental, dias_restantes: daysLeft(venceEm, agora) };
    }
    return rental;
  }

  /** Um aluguel da sessão (404 se não existe, é de outra sessão ou o id não é uuid). */
  async get(session: TestSession, id: string): Promise<Rental> {
    await this.state.ensureInitialized(session);
    const row = UUID.test(id)
      ? await this.prisma.rental.findFirst({
          where: { id, sessionId: session.id },
          include: { game: true, rentalOrders: { include: { order: true } } },
        })
      : null;
    if (!row) throw new ProblemException(HttpStatus.NOT_FOUND, ALUGUEL_NAO_ENCONTRADO);
    const agora = now(session);
    return toRental(row, agora);
  }

  /**
   * "Jogar" (seção 5.9 do spec): comprado, aluguel ativo ou jogo do plano com acesso → 200. Sem acesso:
   * aluguel agendado/expirado → 403 do aluguel (têm prioridade se o jogo foi alugado); jogo de plano → 403
   * do plano; jogo fora de qualquer plano, não comprado e nunca alugado → 404.
   */
  async play(session: TestSession, jogoId: number): Promise<PlayResponse> {
    await this.state.ensureInitialized(session);
    const agora = now(session);
    const comprado = await this.prisma.libraryEntry.findUnique({
      where: { sessionId_gameId: { sessionId: session.id, gameId: jogoId } },
      include: { game: true },
    });
    const resposta = (nome: string): PlayResponse => ({ jogo: nome, iniciado_em: agora.toISOString() });
    if (comprado) return resposta(comprado.game.nome);
    const alugueis = await this.prisma.rental.findMany({
      where: { sessionId: session.id, gameId: jogoId },
      include: { game: true },
    });
    const visto = alugueis.map((r) => ({ r, status: rentalStatus(r, agora) }));
    const ativo = visto.find((v) => v.status === "ativo");
    if (ativo) return resposta(ativo.r.game.nome);

    const jogo = GAMES.find((g) => g.id === jogoId);
    const planos = jogo?.planos ?? [];
    const { plano, acesso, pendente } =
      planos.length > 0
        ? await this.subscription.planAccess(session)
        : { plano: null, acesso: false, pendente: false };
    const cobre = plano !== null && planIncludes(plano, planos);
    if (jogo && cobre && acesso) return resposta(jogo.nome);
    // ⚠️ Bug proposital (SUB_RECUSA_MANTEM_ACESSO): com a renovação recusada (`pendente`), os jogos do plano
    // continuam abrindo.
    if (jogo && cobre && pendente && isActive(session, "SUB_RECUSA_MANTEM_ACESSO", this.env)) {
      return resposta(jogo.nome);
    }

    const agendado = visto.find((v) => v.status === "agendado");
    if (agendado) throw new ProblemException(HttpStatus.FORBIDDEN, aluguelComecaEm(agendado.r.inicio));
    const expirado = visto
      .filter((v) => v.status === "expirado")
      .sort((a, b) => b.r.venceEm.getTime() - a.r.venceEm.getTime())[0];
    if (expirado) {
      // ⚠️ Bug proposital (RNT_EXPIRADO_JOGA): "Jogar" funciona com o aluguel expirado.
      if (isActive(session, "RNT_EXPIRADO_JOGA", this.env)) return resposta(expirado.r.game.nome);
      throw new ProblemException(HttpStatus.FORBIDDEN, ALUGUEL_EXPIROU_JOGAR);
    }

    const menor = cheapestPlanFor(planos);
    if (menor) {
      if (cobre && pendente) throw new ProblemException(HttpStatus.FORBIDDEN, ACESSO_PENDENTE);
      // Assinatura com acesso (ou pendente) num plano que não inclui o jogo: só o Básico, e o jogo é do Premium.
      if (acesso || pendente) throw new ProblemException(HttpStatus.FORBIDDEN, JOGO_DO_PREMIUM);
      throw new ProblemException(HttpStatus.FORBIDDEN, menor === "basico" ? ASSINE_BASICO : ASSINE_PREMIUM);
    }
    throw new ProblemException(HttpStatus.NOT_FOUND, SEM_ACESSO);
  }

  /**
   * Põe a renovação do aluguel no carrinho. 404 se não é da sessão; 409 se expirou ou foi encerrado, se o
   * último dia passaria de hoje + 60, se o jogo já está no carrinho ou num pedido Pix aguardando pagamento.
   */
  async renew(session: TestSession, rentalId: string, dias: number): Promise<Cart> {
    // O estado inicial (os aluguéis iniciais) precisa existir antes da busca.
    await this.state.ensureInitialized(session);
    const rental = UUID.test(rentalId)
      ? await this.prisma.rental.findFirst({ where: { id: rentalId, sessionId: session.id } })
      : null;
    if (!rental) throw new ProblemException(HttpStatus.NOT_FOUND, ALUGUEL_NAO_ENCONTRADO);
    const status = rentalStatus(rental, now(session));
    if (status === "expirado" || status === "encerrado") {
      throw new ProblemException(HttpStatus.CONFLICT, ALUGUEL_EXPIRADO);
    }
    await this.subscription.assertRentable(session, [rental.gameId]);
    this.cart.conferirLimiteRenovacao(session, rental.venceEm, dias);
    return this.cart.addRenewal(session, rental.id, rental.gameId, dias);
  }
}
