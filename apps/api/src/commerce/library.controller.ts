import { Controller, Get, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type LibraryItem, libraryItemSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { CommerceState } from "./initial-state";

class LibraryItemDto extends createZodDto(libraryItemSchema) {}

const EXEMPLO: LibraryItem[] = [
  { jogo_id: 17, slug: "arena-de-gelo", nome: "Arena de Gelo", comprado_em: "2026-01-08T14:00:00.000Z" },
  {
    jogo_id: 23,
    slug: "torres-de-cristal",
    nome: "Torres de Cristal",
    comprado_em: "2025-12-19T14:00:00.000Z",
  },
];

@ApiTags("Biblioteca")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("library")
export class LibraryController {
  constructor(private readonly state: CommerceState) {}

  @Get()
  @ApiOperation({
    summary: "Jogos comprados",
    description:
      "Exige login. Lista os jogos comprados na sessão, da compra mais nova para a mais antiga. " +
      "Os usuários de teste começam com 2 jogos (Torres de Cristal e Arena de Gelo, de 2 pedidos pagos antes do " +
      "início da sessão); as contas do cadastro começam vazias. O reset dos dados de teste volta a esse estado.",
  })
  @ApiOkResponse({ description: "Jogos comprados.", type: [LibraryItemDto], example: EXEMPLO })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  list(@CurrentSession() session: TestSession): Promise<LibraryItem[]> {
    return this.state.library(session);
  }
}
