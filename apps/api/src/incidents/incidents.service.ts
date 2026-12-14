import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  type Incident,
  type IncidentCreate,
  type IncidentState,
  type IncidentType,
  MSG_INCIDENTE_EM_ANDAMENTO,
} from "@gamebug/shared";
import type { Prisma, SessionIncident } from "@prisma/client";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";

/** Tipos que seguram as cobranças enquanto estão em andamento. */
const SEGURAM_COBRANCA: readonly string[] = ["pagamento_fora", "fora_do_ar", "manutencao"];

/** Linhas ainda não começadas (nem avisadas) no instante `agora`. */
const futuras = (agora: Date): Prisma.SessionIncidentWhereInput => ({
  encerradoEm: null,
  OR: [{ avisoEm: { gt: agora } }, { avisoEm: null, inicio: { gt: agora } }],
});

/** Estado dos incidentes da sessão. Tudo é calculado dos horários gravados, em hora real, sem timers. */
@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  status(row: SessionIncident, agora: Date): Incident["status"] {
    if (row.encerradoEm || agora >= row.fim) return "encerrado";
    if (agora >= row.inicio) return "em_andamento";
    if (row.avisoEm && agora >= row.avisoEm) return "avisado";
    return "agendado";
  }

  toDto(row: SessionIncident, agora: Date): Incident {
    return {
      id: row.id,
      tipo: row.tipo as IncidentType,
      origem: row.origem as Incident["origem"],
      aviso_em: row.avisoEm?.toISOString() ?? null,
      inicio: row.inicio.toISOString(),
      fim: row.fim.toISOString(),
      atraso_ms: row.atrasoMs,
      status: this.status(row, agora),
    };
  }

  /**
   * O incidente não encerrado cujo `(avisoEm ?? inicio) <= agora < fim`. Uma consulta indexada;
   * com dois ao mesmo tempo vale o comando, e a surpresa sobreposta é encerrada. Dentro de uma transação,
   * passe o cliente dela (`db`): assim não se pede uma segunda conexão do pool enquanto a transação segura a sua.
   */
  async current(
    sessionId: string,
    agora: Date = this.realNow(),
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<SessionIncident | null> {
    const rows = await db.sessionIncident.findMany({
      where: {
        sessionId,
        encerradoEm: null,
        fim: { gt: agora },
        OR: [{ avisoEm: { lte: agora } }, { avisoEm: null, inicio: { lte: agora } }],
      },
      orderBy: [{ origem: "asc" }, { inicio: "asc" }],
    });
    const [primeiro] = rows;
    if (!primeiro) return null;
    if (primeiro.origem === "comando") {
      const sobrepostas = rows.filter((o) => o.origem === "surpresa").map((o) => o.id);
      if (sobrepostas.length > 0) await this.encerrar(sobrepostas, agora, db);
      return primeiro;
    }
    // Só surpresas ativas: vale a primeira cuja hora não chegou com um comando em andamento.
    for (const surpresa of rows) {
      if (!(await this.chegouComComando(surpresa, db))) return surpresa;
      await this.encerrar([surpresa.id], agora, db);
    }
    return null;
  }

  /** Encerra surpresas que não chegaram a valer: não há queda depois delas (`posQuedaAplicado`). */
  private encerrar(ids: string[], agora: Date, db: Prisma.TransactionClient): Promise<unknown> {
    return db.sessionIncident.updateMany({
      where: { id: { in: ids } },
      data: { encerradoEm: agora, posQuedaAplicado: true },
    });
  }

  /**
   * O incidente encerrado chegou a valer: não foi encerrado antes do início (manutenção encerrada no aviso)
   * e, se for surpresa, não foi pulado por um comando em andamento na hora dela.
   */
  async chegouAValer(row: SessionIncident): Promise<boolean> {
    // Encerrada no aviso: o `end()` grava início = fim = encerramento (a mesma regra do `afterOutage`).
    if (row.encerradoEm !== null && row.encerradoEm <= row.inicio) return false;
    return row.origem !== "surpresa" || !(await this.chegouComComando(row));
  }

  /** A hora da surpresa caiu dentro da janela de um comando (o `fim` já reflete um encerramento antecipado). */
  private async chegouComComando(
    surpresa: SessionIncident,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const hora = surpresa.avisoEm ?? surpresa.inicio;
    const comando = await db.sessionIncident.findFirst({
      where: {
        sessionId: surpresa.sessionId,
        origem: "comando",
        fim: { gt: hora },
        OR: [{ avisoEm: { lte: hora } }, { avisoEm: null, inicio: { lte: hora } }],
      },
      select: { id: true },
    });
    return comando !== null;
  }

  async state(sessionId: string): Promise<IncidentState> {
    const agora = this.realNow();
    const atual = await this.current(sessionId, agora);
    const proximos = await this.prisma.sessionIncident.findMany({
      where: { sessionId, ...futuras(agora) },
      orderBy: { inicio: "asc" },
    });
    return {
      atual: atual ? this.toDto(atual, agora) : null,
      proximos: proximos.map((r) => this.toDto(r, agora)),
    };
  }

  /**
   * Dispara um incidente agora. A manutenção avisa já e começa depois do aviso. Conferir e gravar com a linha
   * da sessão travada: dois disparos simultâneos não passam juntos pela conferência (um 201, o outro 409).
   */
  async create(sessionId: string, input: IncidentCreate): Promise<Incident> {
    const { row, agora } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM test_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
      // A hora é lida depois da trava: quem esperou vê o incidente de quem gravou antes.
      const agora = this.realNow();
      if (await this.current(sessionId, agora, tx)) {
        throw new ProblemException(HttpStatus.CONFLICT, MSG_INCIDENTE_EM_ANDAMENTO);
      }
      const manutencao = input.tipo === "manutencao";
      const inicio = new Date(agora.getTime() + (manutencao ? (input.aviso_segundos ?? 0) * 1000 : 0));
      const fim = new Date(inicio.getTime() + input.segundos * 1000);
      const row = await tx.sessionIncident.create({
        data: {
          sessionId,
          tipo: input.tipo,
          origem: "comando",
          avisoEm: manutencao ? agora : null,
          inicio,
          fim,
          atrasoMs: input.atraso_ms,
        },
      });
      return { row, agora };
    });
    return this.toDto(row, agora);
  }

  /** Encerra o incidente atual, se houver. */
  async end(sessionId: string): Promise<void> {
    const agora = this.realNow();
    const atual = await this.current(sessionId, agora);
    if (!atual) return;
    // Encerrado ainda no aviso (manutenção): não chegou a começar, então início e fim ficam no encerramento,
    // sem `fim` antes do `inicio`.
    const naoComecou = agora < atual.inicio;
    await this.prisma.sessionIncident.update({
      where: { id: atual.id },
      data: {
        encerradoEm: agora,
        fim: atual.fim < agora ? atual.fim : agora,
        ...(naoComecou ? { inicio: agora } : {}),
      },
    });
  }

  /** Apaga as surpresas que ainda não começaram. */
  async cancelSurprises(sessionId: string): Promise<void> {
    await this.prisma.sessionIncident.deleteMany({
      where: { sessionId, origem: "surpresa", ...futuras(this.realNow()) },
    });
  }

  /**
   * Cobranças ficam seguras enquanto o pagamento, o site ou a manutenção estão fora. Dentro de uma transação,
   * passe o cliente dela (`db`), como em `current`.
   */
  async chargesHeld(sessionId: string, db: Prisma.TransactionClient = this.prisma): Promise<boolean> {
    const agora = this.realNow();
    const atual = await this.current(sessionId, agora, db);
    return !!atual && SEGURAM_COBRANCA.includes(atual.tipo) && this.status(atual, agora) === "em_andamento";
  }
}
