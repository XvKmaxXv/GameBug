import { HttpStatus, Injectable } from "@nestjs/common";
import type { InboxMessage as InboxMessageDto } from "@gamebug/shared";
import type { InboxMessage } from "@prisma/client";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";

export const REMETENTE = "GameBug <nao-responda@gamebug.test>";
const NAO_ENCONTRADO = "E-mail não encontrado.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface OutgoingEmail {
  readonly to: string;
  readonly subject: string;
  readonly bodyText: string;
  readonly bodyHtml: string;
  readonly links: readonly string[];
  readonly code: string | null;
  /** Data do e-mail: hora do relógio da conta destinatária. */
  readonly sentAt: Date;
}

const lower = (to: string) => to.trim().toLowerCase();

/** Caixa de e-mail simulada: o site nunca envia e-mail de verdade; tudo cai aqui, por destinatário. */
@Injectable()
export class InboxService {
  constructor(private readonly prisma: PrismaService) {}

  send(email: OutgoingEmail): Promise<InboxMessage> {
    return this.prisma.inboxMessage.create({
      data: { ...email, links: [...email.links], toLower: lower(email.to) },
    });
  }

  /**
   * Da chegada mais recente para a mais antiga (`createdAt`, hora real). O `sentAt` segue o relógio da conta,
   * que pode ser adiantado e depois voltado: ordenar por ele poria um e-mail novo abaixo dos antigos.
   */
  async list(to: string): Promise<InboxMessageDto[]> {
    const rows = await this.prisma.inboxMessage.findMany({
      where: { toLower: lower(to) },
      orderBy: [{ createdAt: "desc" }, { sentAt: "desc" }],
    });
    return rows.map(toDto);
  }

  async get(id: string): Promise<InboxMessageDto> {
    return toDto(await this.find(id));
  }

  async markRead(id: string): Promise<void> {
    const msg = await this.find(id);
    if (!msg.readAt) await this.prisma.inboxMessage.update({ where: { id }, data: { readAt: new Date() } });
  }

  async clear(to: string): Promise<void> {
    await this.prisma.inboxMessage.deleteMany({ where: { toLower: lower(to) } });
  }

  private async find(id: string): Promise<InboxMessage> {
    const msg = UUID.test(id) ? await this.prisma.inboxMessage.findUnique({ where: { id } }) : null;
    if (!msg) throw new ProblemException(HttpStatus.NOT_FOUND, NAO_ENCONTRADO);
    return msg;
  }
}

function toDto(m: InboxMessage): InboxMessageDto {
  return {
    id: m.id,
    para: m.to,
    assunto: m.subject,
    corpo_texto: m.bodyText,
    corpo_html: m.bodyHtml,
    links: m.links,
    codigo: m.code,
    enviado_em: m.sentAt.toISOString(),
    lido: m.readAt !== null,
  };
}
