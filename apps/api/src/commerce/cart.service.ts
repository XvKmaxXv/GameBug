import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Cart } from "@gamebug/shared";
import type { Prisma, TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { JOGO_NAO_ENCONTRADO, CatalogService, type Vigente } from "../catalog/catalog.service";
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import {
  CARRINHO_VAZIO,
  COUPONS,
  CUPOM_EXPIRADO,
  CUPOM_INVALIDO,
  CUPOM_JA_USADO,
  type CouponRule,
} from "./coupons";
import { CommerceState } from "./initial-state";
import { type PriceResult, priceCart } from "./pricing";

export const MAX_ITENS = 10;
export const JA_NO_CARRINHO = "Este jogo já está no carrinho.";
export const JA_NA_BIBLIOTECA = "Você já tem este jogo.";
export const CARRINHO_CHEIO = "O carrinho aceita no máximo 10 jogos.";
export const EM_PIX_AGUARDANDO = "Este jogo está num pedido aguardando pagamento.";
export const FORA_DO_CARRINHO = "Este jogo não está no carrinho.";

/** Maior id que cabe na coluna (Int do Postgres). */
const MAX_INT = 2_147_483_647;
const reais = (centavos: number) => centavos / 100;

/** O cliente do banco, ou o da transação em andamento (o checkout lê o carrinho com a sessão travada). */
export type Db = Prisma.TransactionClient;

/** Item do carrinho com o preço vigente no relógio da sessão. */
export interface CartLine extends Vigente {
  readonly jogoId: number;
}

/** O carrinho calculado no servidor, em centavos. `cupom` é o código que vale (já reavaliado). */
export interface CartSnapshot {
  readonly itens: readonly CartLine[];
  readonly cupom: string | null;
  readonly totais: PriceResult;
  /** Motivo de o cupom ter saído do carrinho nesta leitura (só nela). */
  readonly aviso: string | null;
}

const regra = (codigo: string): CouponRule | undefined =>
  Object.hasOwn(COUPONS, codigo) ? COUPONS[codigo] : undefined;

/** Carrinho da sessão (só compra), na caixa de areia. Totais e cupom sempre calculados aqui. */
@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly catalog: CatalogService,
    private readonly state: CommerceState,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  async get(session: TestSession): Promise<Cart> {
    await this.state.ensureInitialized(session);
    return this.read(session);
  }

  /** Lê o carrinho (o estado inicial já existe). */
  private async read(session: TestSession): Promise<Cart> {
    return this.toCart(session, await this.snapshot(session));
  }

  async add(session: TestSession, jogoId: number): Promise<Cart> {
    await this.state.ensureInitialized(session);
    if (!(await this.catalog.vigentes(session)).has(jogoId)) {
      throw new ProblemException(HttpStatus.NOT_FOUND, JOGO_NAO_ENCONTRADO);
    }
    const where = { sessionId: session.id };
    await this.prisma.$transaction(async (tx) => {
      // Trava a sessão: adições simultâneas não passam do limite.
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      // O carrinho retido vencido sai antes: o jogo novo não pode ser apagado junto, nem os retidos contar.
      await this.releaseExpiredHold(session, tx);
      if (await tx.cartItem.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } })) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NO_CARRINHO);
      }
      // ⚠️ Bug proposital (CHK_ACEITA_JOGO_COMPRADO): não confere a biblioteca.
      if (
        !isActive(session, "CHK_ACEITA_JOGO_COMPRADO", this.env) &&
        (await tx.libraryEntry.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } }))
      ) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NA_BIBLIOTECA);
      }
      const pix = await tx.order.findFirst({
        where: {
          ...where,
          status: "aguardando_pagamento",
          pixExpiraEm: { gt: now(session) },
          items: { some: { gameId: jogoId } },
        },
      });
      if (pix) throw new ProblemException(HttpStatus.CONFLICT, EM_PIX_AGUARDANDO);
      if ((await tx.cartItem.count({ where })) >= MAX_ITENS) {
        throw new ProblemException(HttpStatus.CONFLICT, CARRINHO_CHEIO);
      }
      await tx.cartItem.create({ data: { ...where, gameId: jogoId, addedAt: now(session) } });
    });
    return this.read(session);
  }

  async remove(session: TestSession, jogoId: number): Promise<Cart> {
    await this.state.ensureInitialized(session);
    const { count } =
      Number.isSafeInteger(jogoId) && jogoId <= MAX_INT
        ? await this.prisma.cartItem.deleteMany({ where: { sessionId: session.id, gameId: jogoId } })
        : { count: 0 };
    if (count === 0) throw new ProblemException(HttpStatus.NOT_FOUND, FORA_DO_CARRINHO);
    return this.read(session);
  }

  async applyCoupon(session: TestSession, codigo: string): Promise<Cart> {
    await this.state.ensureInitialized(session);
    // ⚠️ Bug proposital (CHK_CUPOM_LENTO): aplicar o cupom demora 8 s.
    if (isActive(session, "CHK_CUPOM_LENTO", this.env)) await this.sleep(8000);

    // ⚠️ Bug proposital (CHK_CUPOM_CAIXA_ESPACO): compara o texto cru (caixa e espaços contam).
    const chave = isActive(session, "CHK_CUPOM_CAIXA_ESPACO", this.env)
      ? codigo
      : codigo.trim().toUpperCase();
    const cupom = regra(chave);
    if (!cupom) throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, CUPOM_INVALIDO);
    if (cupom.tipo === "expirado")
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, CUPOM_EXPIRADO);
    if (await this.jaUsado(session, chave, cupom)) {
      throw new ProblemException(HttpStatus.CONFLICT, CUPOM_JA_USADO);
    }
    // Só os itens: reavaliar aqui poderia tirar o cupom anterior sem aviso, mesmo com o novo recusado.
    const itens = await this.lines(session);
    const { recusa } = priceCart(itens, cupom, this.opts(session));
    if (recusa) {
      const status = recusa === CARRINHO_VAZIO ? HttpStatus.CONFLICT : HttpStatus.UNPROCESSABLE_ENTITY;
      throw new ProblemException(status, recusa);
    }
    await this.prisma.testSession.update({ where: { id: session.id }, data: { cartCoupon: chave } });
    return this.read(session);
  }

  async removeCoupon(session: TestSession): Promise<Cart> {
    await this.state.ensureInitialized(session);
    await this.prisma.testSession.update({ where: { id: session.id }, data: { cartCoupon: null } });
    return this.read(session);
  }

  /**
   * Carrinho calculado agora: itens com o preço vigente e o cupom reavaliado. Se o cupom deixou de valer,
   * sai do carrinho, e `aviso` traz o motivo (só para quem o tirou, se houver leituras simultâneas).
   * O estado inicial da compra já precisa existir. `db` é a transação de quem já travou a sessão; nesse
   * caso, passe também os `vigentes` lidos antes dela (a transação não pode pedir outra conexão do pool).
   */
  async snapshot(
    session: TestSession,
    db: Db = this.prisma,
    vigentes?: ReadonlyMap<number, Vigente>,
  ): Promise<CartSnapshot> {
    // Primeiro os itens (que liberam o carrinho retido vencido), depois o cupom.
    const itens = await this.lines(session, db, vigentes);
    // Lido do banco: o `session` da requisição pode estar desatualizado.
    const { cartCoupon } = await db.testSession.findUniqueOrThrow({
      where: { id: session.id },
      select: { cartCoupon: true },
    });
    const opts = this.opts(session);
    if (!cartCoupon) return { itens, cupom: null, totais: priceCart(itens, null, opts), aviso: null };

    const cupom = regra(cartCoupon);
    const totais = cupom ? priceCart(itens, cupom, opts) : null;
    let recusa = totais ? totais.recusa : CUPOM_INVALIDO;
    if (!recusa && cupom && (await this.jaUsado(session, cartCoupon, cupom, db))) recusa = CUPOM_JA_USADO;
    if (!recusa && totais) return { itens, cupom: cartCoupon, totais, aviso: null };

    const { count } = await db.testSession.updateMany({
      where: { id: session.id, cartCoupon },
      data: { cartCoupon: null },
    });
    return { itens, cupom: null, totais: priceCart(itens, null, opts), aviso: count > 0 ? recusa : null };
  }

  /**
   * Itens do carrinho com o preço vigente, sem reavaliar o cupom (libera antes o carrinho retido vencido).
   * Dentro de uma transação, passe os `vigentes` lidos antes dela.
   */
  async lines(
    session: TestSession,
    db: Db = this.prisma,
    vigentes?: ReadonlyMap<number, Vigente>,
  ): Promise<CartLine[]> {
    await this.releaseExpiredHold(session, db);
    const [rows, precos] = await Promise.all([
      db.cartItem.findMany({
        where: { sessionId: session.id },
        orderBy: [{ addedAt: "asc" }, { gameId: "asc" }],
      }),
      vigentes ?? this.catalog.vigentes(session),
    ]);
    return rows.map((r) => ({ jogoId: r.gameId, ...precos.get(r.gameId)! }));
  }

  /**
   * Fim da janela do carrinho retido (CHK_PAGAMENTO_DUPLICADO): passada a hora real de `cartHoldUntil`,
   * o carrinho que o pagamento deixou de limpar esvazia (itens e cupom) e o campo volta a null.
   */
  private async releaseExpiredHold(session: TestSession, db: Db): Promise<void> {
    // Na maioria das leituras só lê: escreve apenas se houver retido vencido.
    const { cartHoldUntil } = await db.testSession.findUniqueOrThrow({
      where: { id: session.id },
      select: { cartHoldUntil: true },
    });
    if (!cartHoldUntil || cartHoldUntil > this.realNow()) return;
    const liberar = async (tx: Db) => {
      const { count } = await tx.testSession.updateMany({
        where: { id: session.id, cartHoldUntil: { lte: this.realNow() } },
        data: { cartHoldUntil: null, cartCoupon: null },
      });
      if (count > 0) await tx.cartItem.deleteMany({ where: { sessionId: session.id } });
    };
    // Atômico: na transação de quem chamou, ou numa transação curta própria.
    if (db === this.prisma) await this.prisma.$transaction(liberar);
    else await liberar(db);
  }

  /** Cupom de uso único já consumido por um pedido pago da sessão. */
  private async jaUsado(
    session: TestSession,
    codigo: string,
    cupom: CouponRule,
    db: Db = this.prisma,
  ): Promise<boolean> {
    if (!("umaVez" in cupom && cupom.umaVez)) return false;
    // ⚠️ Bug proposital (CHK_UMAVEZ_REUTILIZAVEL): não confere se o cupom já foi usado.
    if (isActive(session, "CHK_UMAVEZ_REUTILIZAVEL", this.env)) return false;
    const uso = await db.couponUse.findUnique({
      where: { sessionId_codigo: { sessionId: session.id, codigo } },
    });
    return uso !== null;
  }

  /** Opções de cálculo da sessão (os bugs de cálculo do carrinho). */
  opts(session: TestSession) {
    return {
      acumulaPromo: isActive(session, "CHK_CUPOM_ACUMULA_PROMO", this.env),
      truncaPorItem: isActive(session, "CHK_TOTAL_CENTAVO", this.env),
    };
  }

  /** Resposta da API para um carrinho calculado. */
  toCart(session: TestSession, s: CartSnapshot): Cart {
    return {
      itens: s.itens.map((i) => ({
        jogo_id: i.jogoId,
        slug: i.slug,
        nome: i.nome,
        preco: reais(i.precoCentavos),
        preco_promocional: i.promoPrecoCentavos === null ? null : reais(i.promoPrecoCentavos),
        em_promocao: i.emPromocao,
        preco_vigente: reais(i.vigenteCentavos),
        tipo: "compra" as const,
        dias: null,
        inicio: null,
        ultimo_dia: null,
        renovacao_de: null,
      })),
      quantidade: s.itens.length,
      subtotal: reais(s.totais.subtotal),
      cupom: s.cupom ? { codigo: s.cupom, desconto: reais(s.totais.desconto) } : null,
      desconto_cupom: reais(s.totais.desconto),
      total: reais(s.totais.total),
      aviso_cupom: s.aviso,
      agora: now(session).toISOString(),
    };
  }
}
