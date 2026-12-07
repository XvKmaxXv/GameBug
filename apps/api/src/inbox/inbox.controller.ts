import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from "@nestjs/common";
import {
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { type InboxMessage, inboxMessageSchema, inboxQuerySchema } from "@gamebug/shared";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { InboxService, REMETENTE } from "./inbox.service";

class InboxQueryDto extends createZodDto(inboxQuerySchema) {}
class InboxMessageDto extends createZodDto(inboxMessageSchema) {}
class InboxListDto extends createZodDto(z.array(inboxMessageSchema)) {}

const EXEMPLO: InboxMessage = {
  id: "0b7c2f4e-2d1a-4c3b-9e8f-1a2b3c4d5e6f",
  para: "qa+cadastro@exemplo.test",
  assunto: "Confirme seu cadastro no GameBug",
  corpo_texto: "Olá, Ana! Seu código de confirmação é 482913. Válido por 24 horas.",
  corpo_html: "<p>Olá, Ana! Seu código de confirmação é <strong>482913</strong>.</p>",
  links: ["http://localhost:8180/confirmar?token=Zx8…"],
  codigo: "482913",
  enviado_em: "2026-01-10T12:00:00.000Z",
  lido: false,
};

const notFound = ApiNotFoundResponse({
  description: "Mensagem inexistente.",
  type: ProblemDetailsDto,
  example: { type: "about:blank", title: "Não encontrado", status: 404, detail: "E-mail não encontrado." },
});
const toInvalido = ApiUnprocessableEntityResponse({
  description: "`to` ausente ou com formato inválido.",
  type: ProblemDetailsDto,
});

@ApiTags("Caixa de e-mail")
@Controller("inbox")
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  @ApiOperation({
    summary: "Listar e-mails de um destinatário",
    description:
      `Lista os e-mails recebidos por \`to\`, do mais novo para o mais antigo. Não exige login. Remetente: ${REMETENTE}. ` +
      "O destinatário é comparado sem diferenciar maiúsculas de minúsculas. Use um e-mail único por teste.",
  })
  @ApiQuery({ name: "to", example: "qa+cadastro@exemplo.test" })
  @ApiOkResponse({
    description: "Mensagens (lista vazia se não houver).",
    type: InboxListDto,
    example: [EXEMPLO],
  })
  @toInvalido
  list(@Query() query: InboxQueryDto): Promise<InboxMessage[]> {
    return this.inbox.list(query.to);
  }

  @Get(":id")
  @ApiOperation({ summary: "Ler um e-mail", description: "Assunto, corpo em texto e HTML, links e código." })
  @ApiParam({ name: "id", example: EXEMPLO.id })
  @ApiOkResponse({ description: "A mensagem.", type: InboxMessageDto, example: EXEMPLO })
  @notFound
  get(@Param("id") id: string): Promise<InboxMessage> {
    return this.inbox.get(id);
  }

  @Post(":id/read")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Marcar como lido",
    description: "Marca a mensagem como lida (abrir pela tela faz o mesmo).",
  })
  @ApiParam({ name: "id", example: EXEMPLO.id })
  @ApiNoContentResponse({ description: "Marcado como lido." })
  @notFound
  markRead(@Param("id") id: string): Promise<void> {
    return this.inbox.markRead(id);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Limpar a caixa de um destinatário",
    description: "Apaga todos os e-mails de `to`.",
  })
  @ApiQuery({ name: "to", example: "qa+cadastro@exemplo.test" })
  @ApiNoContentResponse({ description: "Caixa limpa." })
  @toInvalido
  clear(@Query() query: InboxQueryDto): Promise<void> {
    return this.inbox.clear(query.to);
  }
}
