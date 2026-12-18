import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  type AddCartItem,
  type Cart,
  type PatchCartItem,
  addDays,
  brasiliaDay,
  diffDays,
  rentalCoverage,
  rentalStatus,
} from "@gamebug/shared";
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
import { SubscriptionService } from "../subscription/subscription.service";
import {
  CARRINHO_VAZIO,
  COUPONS,
  CUPOM_EXPIRADO,
  CUPOM_INVALIDO,
  CUPOM_JA_USADO,
  type CouponRule,
} from "./coupons";
import { CommerceState } from "./initial-state";
import { type PriceResult, type PricedItem, priceCart } from "./pricing";
import {
  INICIO_LONGE,
  INICIO_MAX_DIAS,
  INICIO_NO_PASSADO,
  JA_ALUGA,
  LIMITE_RENOVACAO,
  RENOVACAO_MAX_DIAS,
  RENOVACAO_SEM_INICIO,
  SO_ALUGUEL_TEM_PERIODO,
  ultimoDiaCoberto,
} from "./rental-rules";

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

/**
 * Item do carrinho com o preço vigente no relógio da sessão. No aluguel, `precoCentavos` e `vigenteCentavos`
 * são o preço do período (sem promoção). `ultimoDia` é o certo, sem os bugs de data (eles agem ao gravar).
 */
export interface CartLine extends Vigente {
  readonly jogoId: number;
  readonly tipo: "compra" | "aluguel";
  readonly dias: number | null;
  readonly inicio: string | null;
  readonly ultimoDia: string | null;
  /** Id do aluguel renovado. */
  readonly renovacaoDe: string | null;
}

/** Linha de compra para um jogo (sem aluguel). */
export const compraLine = (jogoId: number, v: Vigente): CartLine => ({
  jogoId,
  ...v,
  tipo: "compra",
  dias: null,
  inicio: null,
  ultimoDia: null,
  renovacaoDe: null,
});

/** O que o cálculo do carrinho precisa de cada linha. */
export const toPriced = (l: CartLine): PricedItem => ({
  vigenteCentavos: l.vigenteCentavos,
  emPromocao: l.emPromocao,
  aluguel: l.tipo === "aluguel",
});

const invalido = (campo: string, mensagem: string) =>
  new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
    { campo, mensagem },
  ]);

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

/** Carrinho da sessão (compras e aluguéis), na caixa de areia. Totais e cupom sempre calculados aqui. */
@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    private readonly catalog: CatalogService,
    private readonly state: CommerceState,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
    private readonly subscription: SubscriptionService,
  ) {}

  async get(session: TestSession): Promise<Cart> {
    await this.state.ensureInitialized(session);
    return this.read(session);
  }

  /** Lê o carrinho (o estado inicial já existe). */
  private async read(session: TestSession): Promise<Cart> {
    return this.toCart(session, await this.snapshot(session));
  }

  async add(session: TestSession, body: AddCartItem): Promise<Cart> {
    await this.state.ensureInitialized(session);
    const jogoId = body.jogo_id;
    const aluguel = body.tipo === "aluguel";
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
      // ⚠️ Bug proposital (CHK_ACEITA_JOGO_COMPRADO): não confere a biblioteca (só na compra).
      if (
        (aluguel || !isActive(session, "CHK_ACEITA_JOGO_COMPRADO", this.env)) &&
        (await tx.libraryEntry.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } }))
      ) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NA_BIBLIOTECA);
      }
      if (aluguel) {
        await this.subscription.assertRentable(session, [jogoId], tx);
        const agora = now(session);
        const alugueis = await tx.rental.findMany({ where: { ...where, gameId: jogoId } });
        if (alugueis.some((r) => ["ativo", "agendado"].includes(rentalStatus(r, agora)))) {
          throw new ProblemException(HttpStatus.CONFLICT, JA_ALUGA);
        }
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
      if (aluguel) {
        this.validarInicio(session, body.inicio!);
        await tx.cartItem.create({
          data: {
            ...where,
            gameId: jogoId,
            addedAt: now(session),
            tipo: "aluguel",
            dias: body.dias!,
            inicio: body.inicio!,
          },
        });
      } else {
        await tx.cartItem.create({ data: { ...where, gameId: jogoId, addedAt: now(session) } });
      }
    });
    return this.read(session);
  }

  /** Troca `dias` e/ou `inicio` de um aluguel do carrinho. */
  async patch(session: TestSession, jogoId: number, body: PatchCartItem): Promise<Cart> {
    await this.state.ensureInitialized(session);
    const where = { sessionId: session.id };
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      await this.releaseExpiredHold(session, tx);
      const item =
        Number.isSafeInteger(jogoId) && jogoId <= MAX_INT
          ? await tx.cartItem.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } })
          : null;
      if (!item) throw new ProblemException(HttpStatus.NOT_FOUND, FORA_DO_CARRINHO);
      if (item.tipo !== "aluguel") {
        throw new ProblemException(HttpStatus.CONFLICT, SO_ALUGUEL_TEM_PERIODO);
      }
      if (item.rentalId && body.inicio !== undefined) {
        throw new ProblemException(HttpStatus.CONFLICT, RENOVACAO_SEM_INICIO);
      }
      if (body.inicio !== undefined) this.validarInicio(session, body.inicio);
      if (item.rentalId && body.dias !== undefined) {
        const rental = await tx.rental.findUnique({ where: { id: item.rentalId } });
        if (rental) this.conferirLimiteRenovacao(session, rental.venceEm, body.dias);
      }
      await tx.cartItem.update({
        where: { sessionId_gameId: { ...where, gameId: jogoId } },
        data: {
          ...(body.dias !== undefined ? { dias: body.dias } : {}),
          ...(body.inicio !== undefined ? { inicio: body.inicio } : {}),
        },
      });
    });
    return this.read(session);
  }

  /**
   * Põe a renovação de um aluguel no carrinho (chamada por `RentalsService.renew`, que já conferiu o aluguel
   * e o limite). Trava a sessão, como a adição, para o limite de itens valer. 409 se o jogo já está no
   * carrinho, num pedido Pix aguardando pagamento (ainda no prazo) ou se o carrinho está cheio.
   */
  async addRenewal(session: TestSession, rentalId: string, jogoId: number, dias: number): Promise<Cart> {
    const where = { sessionId: session.id };
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      await this.releaseExpiredHold(session, tx);
      if (await tx.cartItem.findUnique({ where: { sessionId_gameId: { ...where, gameId: jogoId } } })) {
        throw new ProblemException(HttpStatus.CONFLICT, JA_NO_CARRINHO);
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
      await tx.cartItem.create({
        data: { ...where, gameId: jogoId, addedAt: now(session), tipo: "aluguel", dias, rentalId },
      });
    });
    return this.read(session);
  }

  /** Início de aluguel novo: de hoje até hoje + 30 (422 no campo `inicio`). */
  private validarInicio(session: TestSession, inicio: string): void {
    const hoje = brasiliaDay(now(session));
    // ⚠️ Bug proposital (RNT_INICIO_PASSADO): aceita início antes de hoje (o limite de 30 dias continua).
    if (diffDays(inicio, hoje) < 0 && !isActive(session, "RNT_INICIO_PASSADO", this.env)) {
      throw invalido("inicio", INICIO_NO_PASSADO);
    }
    if (diffDays(inicio, hoje) > INICIO_MAX_DIAS) throw invalido("inicio", INICIO_LONGE);
  }

  /**
   * O último dia coberto depois de renovar `dias` não passa de hoje + 60 (409). Conta a partir do último
   * dia atual do aluguel.
   */
  conferirLimiteRenovacao(session: TestSession, venceEm: Date, dias: number): void {
    const hoje = brasiliaDay(now(session));
    // ⚠️ Bug proposital (RNT_RENOVA_DE_HOJE): conta a renovação a partir de hoje, não do último dia atual.
    const novoUltimo = isActive(session, "RNT_RENOVA_DE_HOJE", this.env)
      ? addDays(hoje, dias - 1)
      : addDays(ultimoDiaCoberto(venceEm), dias);
    if (diffDays(novoUltimo, hoje) > RENOVACAO_MAX_DIAS) {
      throw new ProblemException(HttpStatus.CONFLICT, LIMITE_RENOVACAO);
    }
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
    const { recusa } = priceCart(itens.map(toPriced), cupom, this.opts(session));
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
    if (!cartCoupon)
      return { itens, cupom: null, totais: priceCart(itens.map(toPriced), null, opts), aviso: null };

    const cupom = regra(cartCoupon);
    const totais = cupom ? priceCart(itens.map(toPriced), cupom, opts) : null;
    let recusa = totais ? totais.recusa : CUPOM_INVALIDO;
    if (!recusa && cupom && (await this.jaUsado(session, cartCoupon, cupom, db))) recusa = CUPOM_JA_USADO;
    if (!recusa && totais) return { itens, cupom: cartCoupon, totais, aviso: null };

    const { count } = await db.testSession.updateMany({
      where: { id: session.id, cartCoupon },
      data: { cartCoupon: null },
    });
    return {
      itens,
      cupom: null,
      totais: priceCart(itens.map(toPriced), null, opts),
      aviso: count > 0 ? recusa : null,
    };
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
    const rentalIds = rows.flatMap((r) => (r.rentalId ? [r.rentalId] : []));
    const renovados =
      rentalIds.length > 0 ? await db.rental.findMany({ where: { id: { in: rentalIds } } }) : [];
    return rows.map((r): CartLine => {
      const v = precos.get(r.gameId)!;
      if (r.tipo !== "aluguel" || r.dias === null) return compraLine(r.gameId, v);
      // ⚠️ Bug proposital (RNT_PRECO_PERIODO): o aluguel de 14 dias é cobrado pelo preço de 7.
      const periodo = r.dias === 14 && isActive(session, "RNT_PRECO_PERIODO", this.env) ? 7 : r.dias;
      const preco = v.aluguelCentavos[periodo as 3 | 7 | 14];
      const rental = r.rentalId ? renovados.find((x) => x.id === r.rentalId) : undefined;
      // Renovação: o último dia depois de pagar. Aluguel novo: de `inicio` por `dias`.
      const ultimoDia = r.rentalId
        ? rental
          ? addDays(ultimoDiaCoberto(rental.venceEm), r.dias)
          : null
        : r.inicio
          ? rentalCoverage(r.inicio, r.dias).ultimoDia
          : null;
      return {
        jogoId: r.gameId,
        ...v,
        precoCentavos: preco,
        promoPrecoCentavos: null,
        vigenteCentavos: preco,
        emPromocao: false,
        tipo: "aluguel",
        dias: r.dias,
        inicio: r.rentalId ? null : r.inicio,
        ultimoDia,
        renovacaoDe: r.rentalId,
      };
    });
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
      cupomNoAluguel: isActive(session, "RNT_CUPOM_NO_ALUGUEL", this.env),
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
        tipo: i.tipo,
        dias: i.dias as 3 | 7 | 14 | null,
        inicio: i.inicio,
        ultimo_dia: i.ultimoDia,
        renovacao_de: i.renovacaoDe,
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
