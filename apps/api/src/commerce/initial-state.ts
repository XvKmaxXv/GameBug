import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { LibraryItem } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SandboxRegistry } from "../sandbox/sandbox.registry";

/**
 * Biblioteca inicial dos usuários de teste pré-cadastrados (docs/produto/05-carrinho-e-compra.md).
 * Na ordem dos pedidos: GB-0001 (30 dias antes do início da sessão) e GB-0002 (10 dias antes).
 * Nenhum dos dois pode estar em promoção.
 */
export const INITIAL_LIBRARY_SLUGS = ["torres-de-cristal", "arena-de-gelo"] as const satisfies readonly [
  string,
  string,
];

const DIAS_ANTES = [30, 10] as const;
const DIA_MS = 86_400_000;

export const numeroPedido = (seq: number) => `GB-${String(seq).padStart(4, "0")}`;

/**
 * Estado da compra na caixa de areia da sessão. O estado inicial é criado sob demanda,
 * na 1ª chamada de uma rota da compra (marcado por `commerceInitAt`), para o login não depender deste módulo.
 */
@Injectable()
export class CommerceState implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sandbox: SandboxRegistry,
  ) {}

  /** Reset da caixa de areia: apaga carrinho, pedidos, biblioteca e usos de cupom; a próxima leitura reinicializa. */
  onModuleInit(): void {
    this.sandbox.register("compras", async (session) => {
      const where = { sessionId: session.id };
      await this.prisma.$transaction([
        this.prisma.cartItem.deleteMany({ where }),
        this.prisma.couponUse.deleteMany({ where }),
        this.prisma.libraryEntry.deleteMany({ where }),
        this.prisma.order.deleteMany({ where }),
        this.prisma.testSession.update({
          where: { id: session.id },
          data: {
            cartCoupon: null,
            commerceInitAt: null,
            orderSeq: 0,
            cardOrdersPaid: 0,
            cartHoldUntil: null,
          },
        }),
      ]);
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
      }

      await tx.testSession.update({
        where: { id: session.id },
        data: {
          commerceInitAt: new Date(),
          ...(session.accountId === null ? { orderSeq: INITIAL_LIBRARY_SLUGS.length } : {}),
        },
      });
    });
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
