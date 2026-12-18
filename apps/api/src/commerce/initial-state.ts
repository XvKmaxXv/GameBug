import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type LibraryItem, addDays, brasiliaDay, brasiliaMidnight, rentalCoverage } from "@gamebug/shared";
import { randomUUID } from "node:crypto";
import type { Prisma, TestSession } from "@prisma/client";
import { now } from "../clock/clock";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { diasDeSoma, vencimentoDoDia } from "./rental-expiry";

/**
 * Biblioteca inicial dos usuários de teste pré-cadastrados (docs/produto/05-carrinho-e-compra.md).
 * Na ordem dos pedidos: GB-0001 (30 dias antes do início da sessão) e GB-0002 (10 dias antes).
 * Nenhum dos dois pode estar em promoção.
 */
export const INITIAL_LIBRARY_SLUGS = ["torres-de-cristal", "arena-de-gelo"] as const satisfies readonly [
  string,
  string,
];

/** Aluguéis iniciais (pedido GB-0003, feito há 5 dias): o de 3 dias já expirou, o de 7 segue ativo. */
export const INITIAL_RENTAL_SLUGS = ["reino-de-quartzo", "noite-sem-lua"] as const satisfies readonly [
  string,
  string,
];
const INITIAL_RENTAL_DAYS = [3, 7] as const;
const INITIAL_RENTAL_AGO = 5;

const DIAS_ANTES = [30, 10] as const;
const DIA_MS = 86_400_000;

export const numeroPedido = (seq: number) => `GB-${String(seq).padStart(4, "0")}`;

/**
 * Estado da compra na caixa de areia da sessão. O estado inicial é criado sob demanda,
 * na 1ª chamada de uma rota da compra (marcado por `commerceInitAt`), para o login não depender deste módulo.
 *
 * Regra das transações que leem e gravam o estado da sessão (compra, reset, avaliações, lista de desejos,
 * assinatura): **travar a linha da sessão primeiro** (`SELECT ... FROM test_sessions ... FOR UPDATE`), antes
 * de tocar em qualquer outra linha. Assim, o reset e a 1ª leitura ficam em fila (o estado inicial não é
 * criado duas vezes nem escapa do apagamento), e todas as transações travam na mesma ordem (sem deadlock).
 */
@Injectable()
export class CommerceState implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sandbox: SandboxRegistry,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Reset da caixa de areia: apaga carrinho, pedidos, biblioteca, aluguéis e usos de cupom; a próxima leitura reinicializa. */
  onModuleInit(): void {
    this.sandbox.register("compras", async (session) => {
      const where = { sessionId: session.id };
      await this.prisma.$transaction(async (tx) => {
        // Mesma trava do `ensureInitialized`: um estado inicial sendo criado agora termina antes de ser
        // apagado. Sem ela, os registros dele escapavam do apagamento e o `commerceInitAt` voltava a null
        // com a biblioteca inicial já gravada (toda leitura seguinte da compra dava 500).
        await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
        await tx.cartItem.deleteMany({ where });
        await tx.couponUse.deleteMany({ where });
        await tx.libraryEntry.deleteMany({ where });
        await tx.rentalOrder.deleteMany({ where: { rental: where } });
        await tx.rental.deleteMany({ where });
        await tx.order.deleteMany({ where });
        await tx.testSession.update({
          where: { id: session.id },
          data: {
            cartCoupon: null,
            commerceInitAt: null,
            orderSeq: 0,
            cardOrdersPaid: 0,
            cartHoldUntil: null,
          },
        });
      });
    });
  }

  /**
   * Cria o estado inicial, se ainda não existe. Trava a linha da sessão (`FOR UPDATE`) para que
   * chamadas simultâneas não o dupliquem. Usuários de teste pré-cadastrados (`accountId` null) ganham
   * os 2 pedidos pagos e a biblioteca inicial; contas do cadastro começam vazias.
   */
  async ensureInitialized(session: TestSession): Promise<void> {
    if (session.commerceInitAt) return;
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ commerce_init_at: Date | null }[]>`
        SELECT commerce_init_at FROM test_sessions WHERE id = ${session.id}::uuid FOR UPDATE`;
      if (!rows[0] || rows[0].commerce_init_at) return;

      if (session.accountId === null) {
        const games = await tx.game.findMany({ where: { slug: { in: [...INITIAL_LIBRARY_SLUGS] } } });
        for (const [i, slug] of INITIAL_LIBRARY_SLUGS.entries()) {
          const game = games.find((g) => g.slug === slug);
          if (!game) throw new Error(`Jogo da biblioteca inicial não encontrado: ${slug}`);
          const createdAt = new Date(session.startedAt.getTime() - DIAS_ANTES[i]! * DIA_MS);
          const order = await tx.order.create({
            data: {
              sessionId: session.id,
              numero: numeroPedido(i + 1),
              estadoInicial: true,
              status: "pago",
              createdAt,
              subtotalCentavos: game.precoCentavos,
              cupom: null,
              descontoCentavos: 0,
              totalCentavos: game.precoCentavos,
              pagamentoTipo: "cartao",
              cartaoFinal: "1111",
              parcelas: 1,
              compradorNome: "Usuário de Teste",
              compradorEmail: `${session.username}@exemplo.test`,
              items: {
                create: [
                  {
                    gameId: game.id,
                    precoPagoCentavos: game.precoCentavos,
                    precoOriginalCentavos: game.precoCentavos,
                  },
                ],
              },
            },
          });
          await tx.libraryEntry.create({
            data: { sessionId: session.id, gameId: game.id, compradoEm: createdAt, orderId: order.id },
          });
        }
        await this.createInitialRentals(tx, session);
      }

      await tx.testSession.update({
        where: { id: session.id },
        data: {
          commerceInitAt: now(session),
          ...(session.accountId === null ? { orderSeq: INITIAL_LIBRARY_SLUGS.length + 1 } : {}),
        },
      });
    });
  }

  /** Pedido GB-0003 (2 aluguéis, pago há 5 dias às 12:00 de Brasília), com os `Rental` e os `RentalOrder`. */
  private async createInitialRentals(tx: Prisma.TransactionClient, session: TestSession): Promise<void> {
    const hoje = brasiliaDay(now(session));
    const inicio = addDays(hoje, -INITIAL_RENTAL_AGO);
    const createdAt = new Date(brasiliaMidnight(inicio).getTime() + 12 * 3_600_000);
    const games = await tx.game.findMany({ where: { slug: { in: [...INITIAL_RENTAL_SLUGS] } } });
    const linhas = INITIAL_RENTAL_SLUGS.map((slug, i) => {
      const game = games.find((g) => g.slug === slug);
      if (!game) throw new Error(`Jogo do aluguel inicial não encontrado: ${slug}`);
      const dias = INITIAL_RENTAL_DAYS[i]!;
      const preco = dias === 3 ? game.aluguel3Centavos : game.aluguel7Centavos;
      // Os bugs de vencimento valem também para os aluguéis iniciais (o seed é a base dos testes de data).
      const { ultimoDia } = rentalCoverage(inicio, dias);
      const venceEm = vencimentoDoDia(
        session,
        this.env,
        addDays(inicio, diasDeSoma(session, this.env, dias)),
      );
      return { game, dias, preco, rentalId: randomUUID(), ultimoDia, venceEm };
    });
    const total = linhas.reduce((s, l) => s + l.preco, 0);
    const order = await tx.order.create({
      data: {
        sessionId: session.id,
        numero: numeroPedido(INITIAL_LIBRARY_SLUGS.length + 1),
        estadoInicial: true,
        status: "pago",
        createdAt,
        subtotalCentavos: total,
        cupom: null,
        descontoCentavos: 0,
        totalCentavos: total,
        pagamentoTipo: "cartao",
        cartaoFinal: "1111",
        parcelas: 1,
        compradorNome: "Usuário de Teste",
        compradorEmail: `${session.username}@exemplo.test`,
        items: {
          create: linhas.map((l) => ({
            gameId: l.game.id,
            precoPagoCentavos: l.preco,
            precoOriginalCentavos: l.preco,
            tipo: "aluguel" as const,
            dias: l.dias,
            inicio,
            ultimoDia: l.ultimoDia,
            rentalId: l.rentalId,
          })),
        },
      },
    });
    for (const l of linhas) {
      await tx.rental.create({
        data: {
          id: l.rentalId,
          sessionId: session.id,
          gameId: l.game.id,
          inicio,
          comecaEm: createdAt,
          venceEm: l.venceEm,
          estadoInicial: true,
        },
      });
      await tx.rentalOrder.create({
        data: { rentalId: l.rentalId, orderId: order.id, tipo: "aluguel", dias: l.dias },
      });
    }
  }

  /** Jogos comprados na sessão, da compra mais nova para a mais antiga. */
  async library(session: TestSession): Promise<LibraryItem[]> {
    await this.ensureInitialized(session);
    const entries = await this.prisma.libraryEntry.findMany({
      where: { sessionId: session.id },
      include: { game: true },
      orderBy: [{ compradoEm: "desc" }, { gameId: "asc" }],
    });
    return entries.map((e) => ({
      jogo_id: e.gameId,
      slug: e.game.slug,
      nome: e.game.nome,
      comprado_em: e.compradoEm.toISOString(),
    }));
  }
}
