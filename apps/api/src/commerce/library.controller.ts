import { Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiUnprocessableEntityResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type Library, type PlayResponse, librarySchema, playResponseSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { ProblemException } from "../common/problem-details.filter";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { CommerceState } from "./initial-state";
import { RentalsService } from "./rentals.service";
import { ALUGUEL_EXPIROU_JOGAR, SEM_ACESSO, aluguelComecaEm } from "./rental-rules";

const MAX_INT = 2_147_483_647;

class LibraryDto extends createZodDto(librarySchema) {}
class PlayDto extends createZodDto(playResponseSchema) {}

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
  do_plano: {
    acesso: true,
    jogos: [{ jogo_id: 31, slug: "noite-sem-lua", nome: "Noite sem Lua" }],
  },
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
    return { comprados, alugados, do_plano: { acesso: false, jogos: [] } }; // provisório: a Task 6 liga
  }

  @Post(":jogo_id/play")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Jogar",
    description:
      "Exige login. Funciona para jogo comprado ou com aluguel `ativo`. Aluguel `agendado` ou `expirado` " +
      "responde 403; jogo que não está na biblioteca nem alugado, 404.",
  })
  @ApiParam({ name: "jogo_id", example: 20, description: "Id do jogo." })
  @ApiOkResponse({
    description: "Jogo iniciado.",
    type: PlayDto,
    example: { jogo: "Noite sem Lua", iniciado_em: "2026-12-07T15:00:00.000Z" },
  })
  @ApiForbiddenResponse({
    description: "Aluguel agendado ou expirado.",
    type: ProblemDetailsDto,
    examples: {
      agendado: {
        summary: aluguelComecaEm("2026-12-10"),
        value: { type: "about:blank", title: "Proibido", status: 403, detail: aluguelComecaEm("2026-12-10") },
      },
      expirado: {
        summary: ALUGUEL_EXPIROU_JOGAR,
        value: { type: "about:blank", title: "Proibido", status: 403, detail: ALUGUEL_EXPIROU_JOGAR },
      },
    },
  })
  @ApiNotFoundResponse({
    description: "O jogo não está na biblioteca nem alugado.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Não encontrado", status: 404, detail: SEM_ACESSO },
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` não é um número inteiro.",
    type: ProblemDetailsDto,
    example: {
      type: "about:blank",
      title: "Dados inválidos",
      status: 422,
      detail: "Os dados enviados são inválidos.",
      errors: [{ campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" }],
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  play(@Param("jogo_id") jogoId: string, @CurrentSession() session: TestSession): Promise<PlayResponse> {
    if (!/^\d+$/.test(jogoId)) {
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
        { campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" },
      ]);
    }
    const id = Number(jogoId);
    // Fora do Int do banco o jogo não existe (e o Prisma recusaria a consulta).
    if (!Number.isSafeInteger(id) || id > MAX_INT) {
      throw new ProblemException(HttpStatus.NOT_FOUND, SEM_ACESSO);
    }
    return this.rentals.play(session, id);
  }
}
