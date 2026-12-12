import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  type OnModuleDestroy,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import {
  MSG_FORA_DO_AR,
  MSG_NOTIFICACAO_NAO_ENCONTRADA,
  type IncidentEvent,
  type NotificationList,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request, Response } from "express";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { publicOrigin } from "../common/public-origin";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { IncidentsService } from "../incidents/incidents.service";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { SessionsService } from "../sessions/sessions.service";
import { incidentEvent, NotificationsService } from "./notifications.service";
import { type HubEvent, REALTIME_TIMINGS, RealtimeHub, type RealtimeTimings } from "./realtime-hub";

const LISTA: NotificationList = {
  itens: [
    {
      id: "5b0c2a52-3d0e-4a39-9a54-6c1f1d6a7e21",
      tipo: "aluguel_vencendo",
      titulo: "Seu aluguel vence amanhã",
      mensagem: "O aluguel de Noite sem Lua vence em 13/12/2026 às 00:00.",
      link: "/biblioteca?aba=alugados",
      criada_em: "2026-12-12T15:00:00.000Z",
      lida: false,
    },
    {
      id: "0d9f3b1e-8a47-4c55-b2f6-3e7a9c4d1b08",
      tipo: "pedido_confirmado",
      titulo: "Pedido GB-0004 confirmado",
      mensagem: "Seu pagamento foi aprovado.",
      link: "/pedidos/7a1e5c90-2b34-4d6f-8e01-9c3b5d7f1a24",
      criada_em: "2026-12-12T14:30:00.000Z",
      lida: true,
    },
  ],
  nao_lidas: 1,
};

const NAO_ENCONTRADA = {
  type: "about:blank",
  title: "Não encontrado",
  status: 404,
  detail: MSG_NOTIFICACAO_NAO_ENCONTRADA,
};

const EVENTO_INCIDENTE: IncidentEvent = {
  tipo: "manutencao",
  aviso_em: "2026-12-12T15:00:00.000Z",
  inicio: "2026-12-12T15:00:30.000Z",
  fim: "2026-12-12T15:01:00.000Z",
  status: "avisado",
};

const CANAL_EXEMPLO =
  `id: 7\nevent: notificacao\ndata: ${JSON.stringify(LISTA.itens[1])}\n\n` +
  `event: incidente\ndata: ${JSON.stringify(EVENTO_INCIDENTE)}\n\n` +
  ": ping\n\n";

const FORA_DO_AR = {
  type: "about:blank",
  title: "Serviço indisponível",
  status: 503,
  detail: MSG_FORA_DO_AR,
  motivo: "fora_do_ar",
};

/** Sequência do `Last-Event-ID` (inteiro não negativo), ou null. */
function parseSeq(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^\d{1,15}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

function formatEvent(e: HubEvent): string {
  return e.tipo === "notificacao"
    ? `id: ${e.seq}\nevent: notificacao\ndata: ${JSON.stringify(e.dados)}\n\n`
    : `event: incidente\ndata: ${JSON.stringify(e.dados)}\n\n`;
}

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Notificações")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("notifications")
export class NotificationsController implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsController.name);
  /** Canais abertos (fechados ao desligar o app) e os ticks ainda rodando. */
  private readonly abertos = new Set<() => void>();
  private readonly ticks = new Set<Promise<void>>();

  constructor(
    private readonly notifications: NotificationsService,
    private readonly hub: RealtimeHub,
    private readonly sessions: SessionsService,
    private readonly incidents: IncidentsService,
    @Inject(REALTIME_TIMINGS) private readonly timings: RealtimeTimings,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  async onModuleDestroy(): Promise<void> {
    for (const fechar of [...this.abertos]) fechar();
    await Promise.allSettled([...this.ticks]);
  }

  @Get()
  @ApiOperation({
    summary: "Listar as notificações",
    description:
      "Exige login. Calcula antes os avisos por data pelo relógio da sessão (aluguel perto de vencer ou vencido, " +
      "teste grátis, promoção da lista de desejos) e os de estado (pedido pago, cobrança da assinatura), e devolve " +
      "as 50 mais novas, da mais nova para a mais antiga. `nao_lidas` conta todas as não lidas da sessão, " +
      "não só as 50 devolvidas. Cada aviso por data sai uma vez só.",
  })
  @ApiOkResponse({ description: "As notificações e o total de não lidas.", example: LISTA })
  @unauthorized
  list(@CurrentSession() session: TestSession, @Req() req: Request): Promise<NotificationList> {
    return this.notifications.list(session, publicOrigin(req));
  }

  @Get("stream")
  @ApiOperation({
    summary: "Canal de notificações em tempo real",
    description:
      "Exige login. Resposta `text/event-stream` que fica aberta. Eventos: `notificacao` (os dados de uma " +
      "notificação; o campo `id:` do evento é a sequência dela na sessão) e `incidente` (`{ tipo, aviso_em, " +
      "inicio, fim, status }`, no aviso da manutenção, no começo e no fim de cada incidente). Um comentário " +
      "`: ping` sai a cada 15 s. Com o cabeçalho `Last-Event-ID` (ou `?ultimo=`), reenvia primeiro as " +
      "notificações criadas depois dessa sequência. A cada 5 s o canal calcula os avisos e confere a sessão " +
      "(sem contar como atividade): fecha quando ela acaba, e quando o site sai do ar ou entra em manutenção " +
      "(depois de mandar o evento `incidente`). Durante a queda, abrir o canal responde 503.",
  })
  @ApiProduces("text/event-stream")
  @ApiQuery({
    name: "ultimo",
    required: false,
    description: "Alternativa ao cabeçalho `Last-Event-ID`: a última sequência recebida.",
    example: 7,
  })
  @ApiOkResponse({
    description: "Canal aberto: eventos `notificacao` e `incidente` e o comentário `: ping`.",
    content: { "text/event-stream": { schema: { type: "string" }, example: CANAL_EXEMPLO } },
  })
  // Os erros saem em JSON (Problem Details), não no formato do canal.
  @ApiServiceUnavailableResponse({
    description: "Site fora do ar ou em manutenção (com `Retry-After`).",
    content: {
      "application/json": { schema: { $ref: getSchemaPath(ProblemDetailsDto) }, example: FORA_DO_AR },
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    content: {
      "application/json": {
        schema: { $ref: getSchemaPath(ProblemDetailsDto) },
        example: UNAUTHORIZED_EXAMPLE,
      },
    },
  })
  async stream(
    @CurrentSession() session: TestSession,
    @Req() req: Request,
    @Res() res: Response,
    @Query("ultimo") ultimo?: string,
  ): Promise<void> {
    const origin = publicOrigin(req);
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    let fechado = false;
    const ultimoId = parseSeq(req.headers["last-event-id"] ?? ultimo);
    /** Eventos `incidente` já mandados neste canal (o do fechamento pode já ter chegado pelo hub). */
    const incidentesEnviados = new Set<string>();
    /** Notificações já mandadas neste canal, pelo id. */
    const notificacoesEnviadas = new Set<string>();
    const escrever = (e: HubEvent): void => {
      if (fechado) return;
      if (e.tipo === "notificacao") {
        // Nada sai duas vezes: a publicação atrasada (o sync grava, manda os e-mails e só depois publica) pode
        // chegar depois do reenvio que já levou a mesma notificação, ou trazer uma que o cliente já tinha
        // (sequência até o Last-Event-ID). O filtro é pelo id, e não pela maior sequência mandada, porque
        // o reset da caixa de areia recomeça a sequência em 1 com o canal aberto.
        if (notificacoesEnviadas.has(e.dados.id) || (ultimoId !== null && e.seq <= ultimoId)) return;
        notificacoesEnviadas.add(e.dados.id);
      } else {
        const chave = `${e.dados.tipo}|${e.dados.inicio}|${e.dados.status}`;
        if (incidentesEnviados.has(chave)) return;
        incidentesEnviados.add(chave);
      }
      res.write(formatEvent(e));
    };

    // Inscreve antes de reenviar, guardando o que chegar enquanto isso, para nada se perder entre os dois.
    let fila: HubEvent[] | null = [];
    const cancelar = this.hub.subscribe(session.id, (e) => (fila ? fila.push(e) : escrever(e)));
    const timers: NodeJS.Timeout[] = [];
    const fechar = (): void => {
      if (fechado) return;
      fechado = true;
      for (const t of timers) clearInterval(t);
      cancelar();
      this.abertos.delete(fechar);
      res.end();
    };
    this.abertos.add(fechar);
    res.on("close", fechar);

    if (ultimoId !== null) {
      try {
        for (const { seq, ...dados } of await this.notifications.since(session, ultimoId)) {
          escrever({ tipo: "notificacao", seq, dados });
        }
      } catch (e) {
        // Os cabeçalhos já saíram: o erro não vira resposta; o canal fecha e o cliente reconecta.
        this.logger.warn(`Reenvio do canal falhou: ${e instanceof Error ? e.message : String(e)}`);
        fechar();
        return;
      }
    }
    for (const e of fila) escrever(e);
    fila = null;
    if (fechado) return;

    let rodando = false;
    const conferir = async (): Promise<void> => {
      // Uma sincronização demora; o tick seguinte não começa outra por cima.
      if (rodando || fechado) return;
      rodando = true;
      try {
        const viva = await this.sessions.findAlive(session.id);
        if (!viva || !(await this.sessions.checkDeadlines(viva))) return fechar();
        await this.notifications.sync(viva, origin);
        if (fechado) return;
        const agora = this.realNow();
        const atual = await this.incidents.current(session.id, agora);
        if (
          atual &&
          (atual.tipo === "fora_do_ar" || atual.tipo === "manutencao") &&
          this.incidents.status(atual, agora) === "em_andamento"
        ) {
          escrever({ tipo: "incidente", dados: incidentEvent(this.incidents.toDto(atual, agora)) });
          fechar();
        }
      } catch (e) {
        this.logger.warn(`Tick do canal falhou: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        rodando = false;
      }
    };
    timers.push(
      setInterval(() => {
        const p = conferir().finally(() => this.ticks.delete(p));
        this.ticks.add(p);
      }, this.timings.tickMs),
      setInterval(() => {
        if (!fechado) res.write(": ping\n\n");
      }, this.timings.pingMs),
    );
  }

  // Declarada antes de `:id/read`, para a rota fixa nunca ser lida como um id.
  @Post("read-all")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Marcar todas como lidas",
    description: "Exige login. Marca todas as notificações da sessão como lidas.",
  })
  @ApiNoContentResponse({ description: "Todas marcadas como lidas." })
  @unauthorized
  async readAll(@CurrentSession() session: TestSession): Promise<void> {
    await this.notifications.markAllRead(session);
  }

  @Post(":id/read")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Marcar uma notificação como lida",
    description:
      "Exige login. Marcar uma notificação que já está lida não muda nada. Notificação inexistente, de outra " +
      "sessão ou com `id` que não é um UUID responde 404.",
  })
  @ApiParam({ name: "id", description: "Id da notificação.", example: LISTA.itens[0]!.id })
  @ApiNoContentResponse({ description: "Notificação marcada como lida." })
  @ApiNotFoundResponse({
    description: "Notificação inexistente ou de outra sessão.",
    type: ProblemDetailsDto,
    example: NAO_ENCONTRADA,
  })
  @unauthorized
  async read(@CurrentSession() session: TestSession, @Param("id") id: string): Promise<void> {
    await this.notifications.markRead(session, id);
  }
}
