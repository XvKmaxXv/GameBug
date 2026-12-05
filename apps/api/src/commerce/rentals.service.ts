// ⚠️ Os ramos RNT_VENCE_DIA_ANTES, RNT_VIRADA_UTC e RNT_RENOVA_DE_HOJE são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  type Cart,
  type Rental,
  addDays,
  brasiliaDay,
  brasiliaMidnight,
  daysLeft,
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
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { CartService } from "./cart.service";
import { CommerceState } from "./initial-state";
import { ALUGUEL_EXPIRADO, ALUGUEL_NAO_ENCONTRADO } from "./rental-rules";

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

  /** Vencimento (00:00 de Brasília do dia `dia`), com o desvio da virada UTC se o bug estiver ligado. */
  private vencimento(session: TestSession, dia: string): Date {
    const meiaNoite = brasiliaMidnight(dia);
    // ⚠️ Bug proposital (RNT_VIRADA_UTC): o vencimento é a meia-noite UTC do dia, 3 h antes da de Brasília.
    return isActive(session, "RNT_VIRADA_UTC", this.env)
      ? new Date(meiaNoite.getTime() - 3 * 3_600_000)
      : meiaNoite;
  }

  /** Dias que entram na soma do vencimento. */
  private diasDeSoma(session: TestSession, dias: number): number {
    // ⚠️ Bug proposital (RNT_VENCE_DIA_ANTES): o vencimento usa N − 1 dias.
    return isActive(session, "RNT_VENCE_DIA_ANTES", this.env) ? dias - 1 : dias;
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
          data: { venceEm: this.vencimento(session, addDays(base, this.diasDeSoma(session, dias))) },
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
          venceEm: this.vencimento(session, addDays(inicio, this.diasDeSoma(session, dias))),
        },
      });
      await tx.orderItem.update({ where: { id: i.id }, data: { rentalId: rental.id } });
      await tx.rentalOrder.create({
        data: { rentalId: rental.id, orderId: order.id, tipo: "aluguel", dias },
      });
    }
  }

  /** Aluguéis da sessão: ativos (vence primeiro o mais próximo), agendados, expirados e encerrados. */
  async list(session: TestSession): Promise<Rental[]> {
    const agora = now(session);
    const rows = await this.prisma.rental.findMany({
      where: { sessionId: session.id },
      include: { game: true, rentalOrders: { include: { order: true } } },
    });
    return rows
      .map((r) => toRental(r, agora))
      .sort(
        (a, b) =>
          GRUPO[a.status] - GRUPO[b.status] ||
          (a.status === "expirado" || a.status === "encerrado"
            ? Date.parse(b.vence_em) - Date.parse(a.vence_em)
            : Date.parse(a.vence_em) - Date.parse(b.vence_em)) ||
          a.jogo_id - b.jogo_id,
      );
  }

  /**
   * Põe a renovação do aluguel no carrinho. 404 se não é da sessão; 409 se expirou ou foi encerrado, se o
   * último dia passaria de hoje + 60 ou se o jogo já está no carrinho.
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
    this.cart.conferirLimiteRenovacao(session, rental.venceEm, dias);
    return this.cart.addRenewal(session, rental.id, rental.gameId, dias);
  }
}
