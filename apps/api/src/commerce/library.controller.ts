import { Controller, Get, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type Library, librarySchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { CommerceState } from "./initial-state";
import { RentalsService } from "./rentals.service";

class LibraryDto extends createZodDto(librarySchema) {}

const EXEMPLO: Library = {
  comprados: [
    { jogo_id: 17, slug: "arena-de-gelo", nome: "Arena de Gelo", comprado_em: "2026-01-08T14:00:00.000Z" },
    {
      jogo_id: 23,
      slug: "torres-de-cristal",
      nome: "Torres de Cristal",
      comprado_em: "2025-12-19T14:00:00.000Z",
    },
  ],
  alugados: [
    {
      id: "0b7e5c52-6f0e-4c1d-9a55-3d1f2f7a9c10",
      jogo_id: 31,
      slug: "noite-sem-lua",
      nome: "Noite sem Lua",
      status: "ativo",
      inicio: "2026-02-01",
      ultimo_dia: "2026-02-07",
      comeca_em: "2026-02-01T15:00:00.000Z",
      vence_em: "2026-02-08T03:00:00.000Z",
      dias_restantes: 2,
      encerrado_em: null,
      pedidos: [{ id: "6c1f6f2e-0a3b-4d7e-8f19-2b5d9e4a7c33", numero: "GB-0003", tipo: "aluguel", dias: 7 }],
    },
  ],
};

@ApiTags("Biblioteca")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("library")
export class LibraryController {
  constructor(
    private readonly state: CommerceState,
    private readonly rentals: RentalsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Biblioteca: comprados e alugados",
    description:
      "Exige login. `comprados`: jogos comprados na sessão, da compra mais nova para a mais antiga. " +
      "`alugados`: aluguéis (ativos, agendados, expirados e encerrados, nessa ordem). Os usuários de teste " +
      "começam com 2 jogos comprados (Torres de Cristal e Arena de Gelo) e 2 aluguéis (Reino de Quartzo, expirado, " +
      "e Noite sem Lua, ativo); as contas do cadastro começam vazias. O reset dos dados de teste volta a esse estado.",
  })
  @ApiOkResponse({ description: "Jogos comprados e alugados.", type: LibraryDto, example: EXEMPLO })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  async list(@CurrentSession() session: TestSession): Promise<Library> {
    const comprados = await this.state.library(session);
    const alugados = await this.rentals.list(session);
    return { comprados, alugados };
  }
}
