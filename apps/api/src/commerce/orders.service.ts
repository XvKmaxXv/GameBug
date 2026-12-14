import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Order, OrderSummary } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { now } from "../clock/clock";
import { compararNumero } from "../common/numero";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { CUPOM_JA_USADO } from "./coupons";
import { JA_NA_BIBLIOTECA } from "./cart.service";
import { applyPaidEffects, CheckoutService, INCLUDE, toOrder } from "./checkout.service";
import { CommerceState } from "./initial-state";
import { RentalsService } from "./rentals.service";

export const PEDIDO_NAO_ENCONTRADO = "Pedido não encontrado.";
export const PIX_EXPIRADO = "Este Pix expirou.";
export const NAO_E_PIX = "Este pedido não é Pix.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const naoEncontrado = () => new ProblemException(HttpStatus.NOT_FOUND, PEDIDO_NAO_ENCONTRADO);

/** Histórico de pedidos da sessão e confirmação do Pix. */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly state: CommerceState,
    private readonly checkout: CheckoutService,
    private readonly rentals: RentalsService,
  ) {}

  /** Do mais novo para o mais antigo (`createdAt`, depois `numero`). */
  async list(session: TestSession): Promise<OrderSummary[]> {
    await this.state.ensureInitialized(session);
    const orders = await this.prisma.order.findMany({
      where: { sessionId: session.id },
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    // O número desempata em ordem numérica (no texto, GB-10000 viria antes de GB-9999).
    orders.sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || compararNumero(b.numero, a.numero),
    );
    return orders.map((o) => {
      const p = toOrder(o, session);
      return {
        id: p.id,
        numero: p.numero,
        criado_em: p.criado_em,
        status: p.status,
        quantidade: p.itens.length,
        total: p.total,
      };
    });
  }

  /** 404 se o pedido não existe, é de outra sessão ou o id não é um uuid. */
  async get(session: TestSession, id: string): Promise<Order> {
    await this.state.ensureInitialized(session);
    const order = UUID.test(id)
      ? await this.prisma.order.findFirst({ where: { id, sessionId: session.id }, include: INCLUDE })
      : null;
    if (!order) throw naoEncontrado();
    const res = toOrder(order, session);
    // ⚠️ Bug proposital (CHK_PEDIDO_SEM_DESCONTO): o detalhe do pedido omite o campo `desconto_cupom`.
    if (isActive(session, "CHK_PEDIDO_SEM_DESCONTO", this.env)) {
      const { desconto_cupom: _omitido, ...semDesconto } = res;
      return semDesconto as Order;
    }
    return res;
  }

  /**
   * Confirma o Pix ("Simular pagamento"). A sessão fica travada (`FOR UPDATE`) na transação: confirmações
   * simultâneas ficam em fila e só a primeira aplica os efeitos e manda o e-mail. Já pago: devolve o pedido.
   */
  async confirmPix(session: TestSession, id: string, origin: string): Promise<Order> {
    await this.state.ensureInitialized(session);
    if (!UUID.test(id)) throw naoEncontrado();

    const r = await this.prisma.$transaction(async (tx) => {
      // O relógio vem do banco, com a sessão travada: o `session` da requisição pode estar desatualizado.
      const [row] = await tx.$queryRaw<{ clock_offset_seconds: number }[]>`
        SELECT clock_offset_seconds FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      if (!row) throw new Error(`Sessão ${session.id} não encontrada.`);
      const agora = now({ clockOffsetSeconds: row.clock_offset_seconds });

      const order = await tx.order.findFirst({ where: { id, sessionId: session.id }, include: INCLUDE });
      if (!order) throw naoEncontrado();
      if (order.pagamentoTipo !== "pix") throw new ProblemException(HttpStatus.CONFLICT, NAO_E_PIX);
      if (order.status === "pago") return { order, confirmado: false, agora };
      if (order.pixExpiraEm !== null && order.pixExpiraEm <= agora) {
        throw new ProblemException(HttpStatus.CONFLICT, PIX_EXPIRADO);
      }

      // O cupom de uso único já consumido por OUTRO pedido: este Pix não confirma e fica aguardando até vencer.
      // ⚠️ Bug proposital (CHK_UMAVEZ_REUTILIZAVEL): não confere se o cupom já foi usado.
      if (order.cupom === "UMAVEZ" && !isActive(session, "CHK_UMAVEZ_REUTILIZAVEL", this.env)) {
        const uso = await tx.couponUse.findUnique({
          where: { sessionId_codigo: { sessionId: session.id, codigo: order.cupom } },
        });
        if (uso && uso.orderId !== id) throw new ProblemException(HttpStatus.CONFLICT, CUPOM_JA_USADO);
      }

      // O relógio pode ter voltado (reset): o Pix reabre, mas o jogo que a sessão já tem não se paga de novo.
      // ⚠️ Bug proposital (CHK_ACEITA_JOGO_COMPRADO): não confere a biblioteca (o mesmo desvio do checkout).
      if (!isActive(session, "CHK_ACEITA_JOGO_COMPRADO", this.env)) {
        const ja = await tx.libraryEntry.count({
          where: { sessionId: session.id, gameId: { in: order.items.map((i) => i.gameId) } },
        });
        if (ja > 0) throw new ProblemException(HttpStatus.CONFLICT, JA_NA_BIBLIOTECA);
      }

      // A renovação de um aluguel que expirou antes da confirmação não vale: 409, e o Pix segue aguardando.
      await this.rentals.validarRenovacoes(tx, session, order.items, agora, false);

      await tx.order.update({ where: { id }, data: { status: "pago" } });
      await applyPaidEffects(tx, {
        sessionId: session.id,
        orderId: id,
        jogoIds: order.items.filter((i) => i.tipo === "compra").map((i) => i.gameId),
        cupom: order.cupom,
        pagoEm: agora,
      });
      await this.rentals.applyPaid(tx, session, order, order.items, agora);
      return { order: { ...order, status: "pago" as const }, confirmado: true, agora };
    });

    const res = toOrder(r.order, session);
    if (r.confirmado) await this.checkout.sendEmail(res, { origin, sentAt: r.agora });
    return res;
  }
}
