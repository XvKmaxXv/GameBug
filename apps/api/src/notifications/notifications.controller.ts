import { Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { MSG_NOTIFICACAO_NAO_ENCONTRADA, type NotificationList } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { publicOrigin } from "../common/public-origin";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { NotificationsService } from "./notifications.service";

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

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Notificações")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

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
