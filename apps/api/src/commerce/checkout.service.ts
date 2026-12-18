// ⚠️ Os ramos CHK_VALIDADE_PASSADA, CHK_PAGAMENTO_DUPLICADO, RNT_INICIO_PASSADO, INC_PEDIDO_FANTASMA e INC_RETRY_DUPLICA_PEDIDO são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import {
  type Cart,
  type CheckoutRequest,
  brasiliaDay,
  installmentOptions,
  isExpiryValid,
  MSG_PAGAMENTO_FORA,
  type Order,
  parseExpiry,
} from "@gamebug/shared";
import type { OrderItem, Prisma, TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { CatalogService, type Vigente } from "../catalog/catalog.service";
import { now } from "../clock/clock";
import { compararNumero } from "../common/numero";
import { ProblemException } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { InboxService } from "../inbox/inbox.service";
import { PrismaService } from "../prisma/prisma.service";
import { SubscriptionService } from "../subscription/subscription.service";
import {
  type CartSnapshot,
  CartService,
  type Db,
  JA_NA_BIBLIOTECA,
  compraLine,
  toPriced,
} from "./cart.service";
import { CARTAO_VENCIDO, DADOS_INVALIDOS, cardOutcome, refusalByLast4 } from "./cards";
import { CARRINHO_VAZIO, COUPONS } from "./coupons";
import { orderConfirmedEmail, pixPendingEmail } from "./emails";
import { CommerceState, numeroPedido } from "./initial-state";
import { priceCart } from "./pricing";
import { INICIO_JA_PASSOU } from "./rental-rules";
import { RentalsService } from "./rentals.service";

export const PRECO_MUDOU = "Os preços mudaram. Confira o novo total.";
export { CARTAO_VENCIDO, DADOS_INVALIDOS, RECUSADO_EMISSOR, SALDO_INSUFICIENTE } from "./cards";
export const PARCELAS_INDISPONIVEIS =
  "Parcelamento indisponível para este total: a parcela mínima é R$ 10,00.";

/** Prazo do Pix, no relógio da sessão. */
export const PIX_MINUTOS = 30;
/** Janela do carrinho retido do CHK_PAGAMENTO_DUPLICADO, em hora real. */
export const JANELA_DUPLICADO_MS = 3000;

export const INCLUDE = {
  items: { include: { game: true }, orderBy: { id: "asc" } },
} as const satisfies Prisma.OrderInclude;
export type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof INCLUDE }>;

const reais = (centavos: number) => centavos / 100;

/** Pedido na resposta da API. O Pix vencido é `expirado`, calculado na leitura pelo relógio da sessão. */
export function toOrder(o: OrderWithItems, session: TestSession): Order {
  const expirado =
    o.status === "aguardando_pagamento" && o.pixExpiraEm !== null && o.pixExpiraEm <= now(session);
  return {
    id: o.id,
    numero: o.numero,
    criado_em: o.createdAt.toISOString(),
    status: expirado ? "expirado" : o.status,
    itens: o.items.map((i) => ({
      jogo_id: i.gameId,
      slug: i.game.slug,
      nome: i.game.nome,
      preco_pago: reais(i.precoPagoCentavos),
      preco_original: reais(i.precoOriginalCentavos),
      tipo: i.tipo,
      dias: i.dias,
      inicio: i.inicio,
      ultimo_dia: i.ultimoDia,
      renovacao: i.tipo === "aluguel" ? i.inicio === null : null,
    })),
    subtotal: reais(o.subtotalCentavos),
    cupom: o.cupom,
    desconto_cupom: reais(o.descontoCentavos),
    total: reais(o.totalCentavos),
    pagamento:
      o.pagamentoTipo === "pix"
        ? { tipo: "pix", codigo: o.pixCodigo ?? "", expira_em: (o.pixExpiraEm ?? o.createdAt).toISOString() }
        : { tipo: "cartao", final: o.cartaoFinal ?? "", parcelas: o.parcelas ?? 1 },
    comprador_email: o.compradorEmail,
  };
}

/** CRC16/CCITT-FALSE, o dígito verificador do "copia e cola" do Pix (campo 63). */
function crc16(s: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(s, "utf8")) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Código Pix "copia e cola" fictício, no formato do BR Code, determinístico pelo pedido:
 * a chave aleatória é o id do pedido e o valor é o total.
 */
export function pixCodigo(orderId: string, totalCentavos: number): string {
  const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;
  const semCrc =
    campo("00", "01") +
    campo("26", campo("00", "br.gov.bcb.pix") + campo("01", orderId)) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", (totalCentavos / 100).toFixed(2)) +
    campo("58", "BR") +
    campo("59", "GAMEBUG TREINO QA") +
    campo("60", "SAO PAULO") +
    campo("62", campo("05", orderId.replace(/-/g, "").slice(0, 25))) +
    "6304";
  return semCrc + crc16(semCrc);
}

/** Os itens do pedido a partir do carrinho (preço vigente e original, e as datas do aluguel). */
const itensDoPedido = (snap: CartSnapshot) =>
  snap.itens.map((i) => ({
    gameId: i.jogoId,
    precoPagoCentavos: i.vigenteCentavos,
    precoOriginalCentavos: i.precoCentavos,
    tipo: i.tipo,
    dias: i.dias,
    inicio: i.inicio,
    ultimoDia: i.ultimoDia,
    // Renovação: o aluguel renovado. O aluguel novo ganha o id ao ser pago. Duplicata: o aluguel do original.
    rentalId: i.renovacaoDe,
  }));

const invalido = (campo: string, mensagem: string) =>
  new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [{ campo, mensagem }]);

type Resultado =
  | { readonly tipo: "pedido"; readonly order: OrderWithItems; readonly criado: boolean }
  | { readonly tipo: "recusado"; readonly motivo: string }
  | { readonly tipo: "preco"; readonly carrinho: Cart }
  | { readonly tipo: "inicio_passou"; readonly carrinho: Cart };

/**
 * Efeitos de um pedido que ficou pago (cartão aprovado ou Pix confirmado): os jogos entram na biblioteca
 * (uma entrada por jogo, a data é a do 1º pedido) e o `UMAVEZ` é gravado como usado. Os jogos comprados também saem da lista de desejos.
 */
export async function applyPaidEffects(
  tx: Prisma.TransactionClient,
  p: {
    readonly sessionId: string;
    readonly orderId: string;
    /** Só os jogos comprados: o aluguel não entra na biblioteca. */
    readonly jogoIds: readonly number[];
    readonly cupom: string | null;
    readonly pagoEm: Date;
  },
): Promise<void> {
  await tx.libraryEntry.createMany({
    data: p.jogoIds.map((gameId) => ({
      sessionId: p.sessionId,
      gameId,
      compradoEm: p.pagoEm,
      orderId: p.orderId,
    })),
    skipDuplicates: true,
  });
  // Só a compra tira da lista de desejos; o aluguel não.
  await tx.wishlistItem.deleteMany({ where: { sessionId: p.sessionId, gameId: { in: [...p.jogoIds] } } });
  const regra = p.cupom && Object.hasOwn(COUPONS, p.cupom) ? COUPONS[p.cupom] : undefined;
  if (regra && "umaVez" in regra && regra.umaVez) {
    // skipDuplicates: o CHK_UMAVEZ_REUTILIZAVEL e a duplicata pagam de novo com o cupom já usado.
    await tx.couponUse.createMany({
      data: [{ sessionId: p.sessionId, codigo: p.cupom!, orderId: p.orderId }],
      skipDuplicates: true,
    });
  }
}

/** Finalização da compra: pagamento simulado (cartões mágicos e Pix), pedido, biblioteca e e-mails. */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
    private readonly state: CommerceState,
    private readonly cart: CartService,
    private readonly catalog: CatalogService,
    private readonly inbox: InboxService,
    private readonly rentals: RentalsService,
    private readonly subscription: SubscriptionService,
  ) {}

  /**
   * Cria o pedido do carrinho, uma vez por `key` (Idempotency-Key) na sessão. Tudo numa transação com
   * a linha da sessão travada (`FOR UPDATE`): envios simultâneos ficam em fila, e o segundo acha o pedido
   * da mesma chave ou o carrinho já vazio. `criado` é false quando a chave já existia.
   * `origin` é a base do link dos e-mails.
   */
  async checkout(
    session: TestSession,
    key: string,
    body: CheckoutRequest,
    origin: string,
  ): Promise<{ order: Order; criado: boolean }> {
    await this.state.ensureInitialized(session);
    // Os preços vêm antes da transação: dentro dela, tudo passa pelo `tx` (uma conexão só do pool).
    const vigentes = await this.catalog.vigentes(session);
    const { atual, r } = await this.prisma.$transaction(async (tx) => {
      // O relógio vem do banco, com a sessão travada: o `session` da requisição pode estar desatualizado
      // (um avanço de relógio simultâneo gravaria o pedido com a hora antiga).
      const [rel] = await tx.$queryRaw<{ clock_offset_seconds: number }[]>`
        SELECT clock_offset_seconds FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      const atual = rel ? { ...session, clockOffsetSeconds: rel.clock_offset_seconds } : session;
      return { atual, r: await this.inTransaction(tx, atual, key, body, vigentes) };
    });

    if (r.tipo === "preco") {
      throw new ProblemException(HttpStatus.CONFLICT, PRECO_MUDOU, undefined, { carrinho: r.carrinho });
    }
    if (r.tipo === "inicio_passou") {
      throw new ProblemException(HttpStatus.CONFLICT, INICIO_JA_PASSOU, undefined, { carrinho: r.carrinho });
    }
    if (r.tipo === "recusado") throw new ProblemException(HttpStatus.PAYMENT_REQUIRED, r.motivo);

    const order = toOrder(r.order, atual);
    if (r.criado) await this.sendEmail(order, { origin, sentAt: now(atual) });
    return { order, criado: r.criado };
  }

  /**
   * ⚠️ Bug proposital (INC_PEDIDO_FANTASMA): no `pagamento_fora`, grava um pedido `recusado` com os itens do
   * carrinho (o carrinho fica igual, nada entra na biblioteca e o cupom não é consumido) e responde o mesmo 503
   * do incidente. O pedido não guarda a chave: repetir depois do incidente cria o pedido de verdade.
   */
  async pedidoFantasma(session: TestSession, body: CheckoutRequest): Promise<never> {
    await this.state.ensureInitialized(session);
    const vigentes = await this.catalog.vigentes(session);
    await this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ order_seq: number }[]>`
        SELECT order_seq FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      if (!row) return;
      const snap = await this.cart.snapshot(session, tx, vigentes);
      if (snap.itens.length === 0) return;
      const id = randomUUID();
      const { pagamento, comprador } = body;
      const agora = now(session);
      await tx.order.create({
        data: {
          id,
          sessionId: session.id,
          numero: numeroPedido(row.order_seq + 1),
          status: "recusado",
          createdAt: agora,
          subtotalCentavos: snap.totais.subtotal,
          cupom: snap.cupom,
          descontoCentavos: snap.totais.desconto,
          totalCentavos: snap.totais.total,
          compradorNome: comprador.nome,
          compradorEmail: comprador.email,
          idempotencyKey: null,
          ...(pagamento.tipo === "cartao"
            ? {
                pagamentoTipo: "cartao",
                cartaoFinal: pagamento.numero.replace(/ /g, "").slice(-4),
                parcelas: pagamento.parcelas,
              }
            : { pagamentoTipo: "pix", pixCodigo: pixCodigo(id, snap.totais.total) }),
          items: { create: itensDoPedido(snap) },
        },
      });
      await tx.testSession.update({ where: { id: session.id }, data: { orderSeq: row.order_seq + 1 } });
    });
    throw new ProblemException(HttpStatus.SERVICE_UNAVAILABLE, MSG_PAGAMENTO_FORA, undefined, {
      motivo: "pagamento_fora",
    });
  }

  /** O pedido já está gravado: uma falha da caixa de e-mail vai para o log, sem derrubar a resposta. */
  async sendEmail(order: Order, ctx: { origin: string; sentAt: Date }): Promise<void> {
    try {
      if (order.status === "pago") await this.inbox.send(orderConfirmedEmail(order, ctx));
      else if (order.status === "aguardando_pagamento") await this.inbox.send(pixPendingEmail(order, ctx));
    } catch (e) {
      this.logger.error(
        `E-mail do pedido ${order.numero} (${order.id}) não enviado: ${e instanceof Error ? e.message : String(e)}`,
        e instanceof Error ? e.stack : undefined,
      );
    }
  }

  private async inTransaction(
    tx: Prisma.TransactionClient,
    session: TestSession,
    key: string,
    body: CheckoutRequest,
    vigentes: ReadonlyMap<number, Vigente>,
  ): Promise<Resultado> {
    const sessionId = session.id;
    // Lido do banco, com a sessão travada: o `session` da requisição pode estar desatualizado.
    const [row] = await tx.$queryRaw<
      { order_seq: number; card_orders_paid: number; cart_hold_until: Date | null }[]
    >`SELECT order_seq, card_orders_paid, cart_hold_until FROM test_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
    if (!row) throw new Error(`Sessão ${sessionId} não encontrada.`);

    // 1. A mesma chave: o mesmo resultado, sem cobrar de novo.
    const existente = await tx.order.findUnique({
      where: { sessionId_idempotencyKey: { sessionId, idempotencyKey: key } },
      include: INCLUDE,
    });
    const agora = now(session);
    const { pagamento, comprador } = body;
    const cartao = pagamento.tipo === "cartao" ? pagamento : null;
    const numeroCartao = cartao ? cartao.numero.replace(/ /g, "") : null;
    const recusa = numeroCartao ? cardOutcome(numeroCartao).recusaImediata : null;

    // ⚠️ Bug proposital (INC_RETRY_DUPLICA_PEDIDO): a chave de um checkout cortado pela queda de conexão
    // não devolve o pedido: um cartão aprovado paga de novo os itens dele, num pedido novo (sem a chave,
    // por causa do único por sessão e chave).
    const reenvio =
      existente !== null &&
      existente.status === "pago" &&
      cartao !== null &&
      recusa === null &&
      isActive(session, "INC_RETRY_DUPLICA_PEDIDO", this.env) &&
      (await tx.sessionIncident.findFirst({
        where: { sessionId, tipo: "queda_conexao", chaveCortada: key },
        select: { id: true },
      })) !== null;
    if (existente && !reenvio) {
      return existente.status === "recusado"
        ? { tipo: "recusado", motivo: refusalByLast4(existente.cartaoFinal ?? "") }
        : { tipo: "pedido", order: existente, criado: false };
    }

    // 2. Validade (o formato e o mês 01-12 o schema já garantiu).
    // ⚠️ Bug proposital (CHK_VALIDADE_PASSADA): aceita cartão com validade no passado.
    if (
      cartao &&
      !isExpiryValid(parseExpiry(cartao.validade)!, agora) &&
      !isActive(session, "CHK_VALIDADE_PASSADA", this.env)
    ) {
      throw invalido("pagamento.validade", CARTAO_VENCIDO);
    }

    // 3. O carrinho. Durante a janela do carrinho retido, ele já foi pago: conta como vazio, menos para o bug.
    const duplicaBug = isActive(session, "CHK_PAGAMENTO_DUPLICADO", this.env);
    const retido = row.cart_hold_until !== null && row.cart_hold_until > this.realNow();
    // ⚠️ Bug proposital (CHK_PAGAMENTO_DUPLICADO): na janela, um cartão aprovado paga de novo o carrinho
    // do último pedido pago (mesmos itens e cupom).
    const duplicata = retido && duplicaBug && cartao !== null && recusa === null;
    const retida = duplicata ? await this.retainedSnapshot(tx, session, vigentes) : null;
    const snap: CartSnapshot | null = reenvio
      ? this.orderSnapshot(existente, session, vigentes)
      : duplicata
        ? (retida?.snap ?? null)
        : retido
          ? null
          : await this.cart.snapshot(session, tx, vigentes);
    if (!snap || snap.itens.length === 0) throw new ProblemException(HttpStatus.CONFLICT, CARRINHO_VAZIO);
    // A duplicata e o reenvio pagam de novo um pedido já pago: as conferências do carrinho não se aplicam.
    const repete = duplicata || reenvio;

    // 3b. Os aluguéis do carrinho: início que já passou (o relógio andou), renovação de aluguel expirado e
    // jogo incluso na assinatura.
    // A duplicata não aplica aluguel de novo: nada a conferir.
    if (!repete) {
      const hoje = brasiliaDay(agora);
      // ⚠️ Bug proposital (RNT_INICIO_PASSADO): não confere se o início já passou.
      if (
        !isActive(session, "RNT_INICIO_PASSADO", this.env) &&
        snap.itens.some((i) => i.tipo === "aluguel" && i.renovacaoDe === null && i.inicio! < hoje)
      ) {
        return { tipo: "inicio_passou", carrinho: this.cart.toCart(session, snap) };
      }
      await this.rentals.validarRenovacoes(
        tx,
        session,
        snap.itens.map((i) => ({ rentalId: i.renovacaoDe, dias: i.dias })),
        agora,
        true,
      );
      // Aluguel ou renovação de jogo incluso na assinatura com acesso (o Pix confirmado não confere de novo).
      await this.subscription.assertRentable(
        session,
        snap.itens.filter((i) => i.tipo === "aluguel").map((i) => i.jogoId),
        tx,
      );
    }

    // Um jogo que a sessão já tem (o Pix vencido volta com o reset do relógio) não se paga de novo.
    // ⚠️ Bug proposital (CHK_ACEITA_JOGO_COMPRADO): não confere a biblioteca; o carrinho retido do
    // CHK_PAGAMENTO_DUPLICADO também paga jogos que já estão nela.
    if (!repete && !isActive(session, "CHK_ACEITA_JOGO_COMPRADO", this.env)) {
      const ja = await tx.libraryEntry.count({
        where: { sessionId, gameId: { in: snap.itens.map((i) => i.jogoId) } },
      });
      if (ja > 0) throw new ProblemException(HttpStatus.CONFLICT, JA_NA_BIBLIOTECA);
    }

    // 4. O total que a tela mostrou. O 409 sai depois do commit: o cupom que deixou de valer sai de vez.
    if (Math.round(body.total_esperado * 100) !== snap.totais.total) {
      return { tipo: "preco", carrinho: this.cart.toCart(session, snap) };
    }

    // 5. Parcelas permitidas para esse total.
    if (cartao && !installmentOptions(snap.totais.total).some((o) => o.n === cartao.parcelas)) {
      throw invalido("pagamento.parcelas", PARCELAS_INDISPONIVEIS);
    }

    // 6. O pedido. O número do cartão e o CVV nunca são gravados: só os 4 últimos dígitos.
    const id = randomUUID();
    const status = cartao ? (recusa ? "recusado" : "pago") : "aguardando_pagamento";
    const order = await tx.order.create({
      data: {
        id,
        sessionId,
        numero: numeroPedido(row.order_seq + 1),
        status,
        createdAt: agora,
        subtotalCentavos: snap.totais.subtotal,
        cupom: snap.cupom,
        descontoCentavos: snap.totais.desconto,
        totalCentavos: snap.totais.total,
        compradorNome: comprador.nome,
        compradorEmail: comprador.email,
        idempotencyKey: reenvio ? null : key,
        ...(cartao
          ? { pagamentoTipo: "cartao", cartaoFinal: numeroCartao!.slice(-4), parcelas: cartao.parcelas }
          : {
              pagamentoTipo: "pix",
              pixCodigo: pixCodigo(id, snap.totais.total),
              pixExpiraEm: new Date(agora.getTime() + PIX_MINUTOS * 60_000),
            }),
        items: { create: itensDoPedido(snap) },
      },
      include: INCLUDE,
    });

    const limpar = async (extra: Prisma.TestSessionUpdateInput = {}) => {
      await tx.cartItem.deleteMany({ where: { sessionId } });
      await tx.testSession.update({
        where: { id: sessionId },
        data: { orderSeq: row.order_seq + 1, cartCoupon: null, cartHoldUntil: null, ...extra },
      });
    };

    // 7. Cartão recusado: o pedido fica no histórico, o carrinho fica igual.
    if (recusa) {
      await tx.testSession.update({ where: { id: sessionId }, data: { orderSeq: row.order_seq + 1 } });
      return { tipo: "recusado", motivo: recusa };
    }

    // 8. Pix: aguarda o pagamento (a biblioteca e o cupom só na confirmação).
    if (!cartao) {
      await limpar();
      return { tipo: "pedido", order, criado: true };
    }

    // Cartão aprovado: biblioteca (uma entrada por jogo, a data é a do 1º pedido) e uso do cupom.
    await applyPaidEffects(tx, {
      sessionId,
      orderId: id,
      jogoIds: snap.itens.filter((i) => i.tipo === "compra").map((i) => i.jogoId),
      cupom: snap.cupom,
      pagoEm: agora,
    });
    await this.rentals.applyPaid(
      tx,
      session,
      order,
      order.items,
      agora,
      reenvio ? existente.id : retida?.orderId,
    );

    if (reenvio) {
      // O pedido do reenvio não mexe no carrinho nem conta para o contador de compras por cartão.
      await tx.testSession.update({ where: { id: sessionId }, data: { orderSeq: row.order_seq + 1 } });
      return { tipo: "pedido", order, criado: true };
    }

    if (duplicata) {
      // O pedido duplicado não conta para o contador (não encadeia um terceiro) e encerra a janela.
      await limpar();
      return { tipo: "pedido", order, criado: true };
    }
    const pagos = row.card_orders_paid + 1;
    // ⚠️ Bug proposital (CHK_PAGAMENTO_DUPLICADO): na 2ª, 4ª... compra por cartão aprovado da sessão,
    // o carrinho não esvazia: fica retido por 3 s (hora real) e um 2º envio com chave nova paga de novo.
    if (duplicaBug && pagos % 2 === 0) {
      await tx.testSession.update({
        where: { id: sessionId },
        data: {
          orderSeq: row.order_seq + 1,
          cardOrdersPaid: pagos,
          cartHoldUntil: new Date(this.realNow().getTime() + JANELA_DUPLICADO_MS),
        },
      });
    } else {
      await limpar({ cardOrdersPaid: pagos });
    }
    return { tipo: "pedido", order, criado: true };
  }

  /**
   * O "carrinho retido" do CHK_PAGAMENTO_DUPLICADO: os itens e o cupom do último pedido pago por cartão,
   * com o preço vigente. O cupom não é conferido de novo (o `UMAVEZ` dá desconto nos dois pedidos).
   */
  private async retainedSnapshot(
    tx: Db,
    session: TestSession,
    vigentes: ReadonlyMap<number, Vigente>,
  ): Promise<{ snap: CartSnapshot; orderId: string } | null> {
    const pagos = await tx.order.findMany({
      where: { sessionId: session.id, status: "pago", pagamentoTipo: "cartao" },
      include: { items: { orderBy: { id: "asc" } } },
    });
    const ultimo = pagos.sort((a, b) => compararNumero(b.numero, a.numero))[0];
    if (!ultimo) return null;
    return { snap: this.orderSnapshot(ultimo, session, vigentes), orderId: ultimo.id };
  }

  /**
   * Os itens e o cupom de um pedido já pago, com o preço vigente, como um carrinho. O cupom não é conferido
   * de novo (o `UMAVEZ` dá desconto nos dois pedidos).
   */
  private orderSnapshot(
    pedido: { readonly cupom: string | null; readonly items: readonly OrderItem[] },
    session: TestSession,
    vigentes: ReadonlyMap<number, Vigente>,
  ): CartSnapshot {
    const itens = pedido.items.flatMap((i) => {
      const v = vigentes.get(i.gameId);
      if (!v) return [];
      if (i.tipo !== "aluguel" || i.dias === null) return [compraLine(i.gameId, v)];
      // Aluguel do pedido original: mesmo período e datas; `renovacaoDe` leva o aluguel dele (já criado ou renovado).
      const preco = v.aluguelCentavos[i.dias as 3 | 7 | 14];
      return [
        {
          jogoId: i.gameId,
          ...v,
          precoCentavos: preco,
          promoPrecoCentavos: null,
          vigenteCentavos: preco,
          emPromocao: false,
          tipo: "aluguel" as const,
          dias: i.dias,
          inicio: i.inicio,
          ultimoDia: i.ultimoDia,
          renovacaoDe: i.rentalId,
        },
      ];
    });
    const opts = this.cart.opts(session);
    const regra = pedido.cupom && Object.hasOwn(COUPONS, pedido.cupom) ? COUPONS[pedido.cupom] : undefined;
    const comCupom = regra ? priceCart(itens.map(toPriced), regra, opts) : null;
    return comCupom && !comCupom.recusa
      ? { itens, cupom: pedido.cupom, totais: comCupom, aviso: null }
      : { itens, cupom: null, totais: priceCart(itens.map(toPriced), null, opts), aviso: null };
  }
}
