import { HttpStatus, Injectable } from "@nestjs/common";
import { type Cart, type Rental, addDays, brasiliaDay, daysLeft, rentalStatus } from "@gamebug/shared";
import type { Game, Order, Rental as RentalRow, RentalOrder, TestSession } from "@prisma/client";
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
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
  ) {}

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
