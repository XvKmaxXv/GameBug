import { Inject, Injectable } from "@nestjs/common";
import { HISTORY_PAGE_SIZE, type HistoryPage, type HistoryQuery } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { isActive } from "../bugs/active";
import { INCLUDE, toOrder } from "../commerce/checkout.service";
import { CommerceState } from "../commerce/initial-state";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SubscriptionService } from "../subscription/subscription.service";
import { describeCharge, describeOrder, pageSlice, sortHistory, type HistoryRow } from "./history";

const numeroDe = (n: string) => Number(n.replace(/\D/g, "")) || 0;

/** Histórico da conta: pedidos, cobranças da assinatura e adições à lista de desejos, ordenados e paginados. */
@Injectable()
export class HistoryService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly commerce: CommerceState,
    private readonly subscription: SubscriptionService,
  ) {}

  async page(session: TestSession, query: HistoryQuery): Promise<HistoryPage> {
    await this.commerce.ensureInitialized(session);
    // As cobranças passam antes pelo relógio da sessão (renovações que já chegaram).
    const cobrancas = await this.subscription.charges(session);
    const where = { sessionId: session.id };
    const [pedidos, adicoes] = await Promise.all([
      this.prisma.order.findMany({ where, include: INCLUDE }),
      this.prisma.wishlistAddition.findMany({ where, include: { game: true } }),
    ]);

    const rows: HistoryRow[] = [
      ...pedidos.map((o): HistoryRow => {
        const p = toOrder(o, session);
        return {
          data: p.criado_em,
          tipo: "pedido",
          numero: p.numero,
          descricao: describeOrder(p.itens.map((i) => i.nome)),
          valor: p.total,
          status: p.status,
          chave: [0, numeroDe(p.numero)],
        };
      }),
      ...cobrancas.map((c): HistoryRow => ({
        data: c.data,
        tipo: "assinatura",
        numero: c.numero,
        descricao: describeCharge(c.tipo, c.plano),
        valor: c.valor,
        status: c.status,
        chave: [1, numeroDe(c.numero)],
      })),
      ...adicoes.map((a): HistoryRow => ({
        data: a.at.toISOString(),
        tipo: "lista_desejos",
        numero: null,
        descricao: `Adicionou ${a.game.nome}`,
        valor: null,
        status: null,
        chave: [2, a.id],
      })),
    ];

    // ⚠️ Bug proposital (PRF_HISTORICO_VALOR_TEXTO): ordena o valor como texto ("R$ 100,00" antes de "R$ 31,80").
    const valorComoTexto = isActive(session, "PRF_HISTORICO_VALOR_TEXTO", this.env);
    const ordenadas = sortHistory(rows, query.ordem, query.direcao, valorComoTexto);
    // ⚠️ Bug proposital (PRF_HISTORICO_PAGINA_REPETE): da página 2 em diante a janela recua 1 e repete o último item da anterior.
    const repete = isActive(session, "PRF_HISTORICO_PAGINA_REPETE", this.env);
    const itens = pageSlice(ordenadas, query.pagina, repete).map(({ chave: _chave, ...item }) => item);
    return {
      itens,
      pagina: query.pagina,
      por_pagina: HISTORY_PAGE_SIZE,
      total: rows.length,
      total_paginas: Math.ceil(rows.length / HISTORY_PAGE_SIZE),
    };
  }
}
