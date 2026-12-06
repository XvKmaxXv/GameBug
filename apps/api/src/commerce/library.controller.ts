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
import { ACESSO_PENDENTE, ASSINE_BASICO, JOGO_DO_PREMIUM } from "../subscription/rules";
import { SubscriptionService } from "../subscription/subscription.service";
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
    private readonly subscription: SubscriptionService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Biblioteca: comprados, alugados e do plano",
    description:
      "Exige login. `comprados`: jogos comprados na sessão, da compra mais nova para a mais antiga. " +
      "`alugados`: aluguéis (ativos, agendados, expirados e encerrados, nessa ordem). Os usuários de teste " +
      "começam com 2 jogos comprados (Torres de Cristal e Arena de Gelo) e 2 aluguéis (Reino de Quartzo, expirado, " +
      "e Noite sem Lua, ativo); as contas do cadastro começam vazias. O reset dos dados de teste volta a esse estado. " +
      "`do_plano`: os jogos do plano da assinatura, em ordem de nome, com `acesso` true em `teste`, `ativa` e " +
      "`cancelada` (dentro do período) e false em `pendente`; sem assinatura (ou `encerrada`), `acesso` false e " +
      "lista vazia. Um jogo comprado que também está no plano aparece nas duas listas.",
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
    const doPlano = await this.subscription.planLibrary(session);
    return { comprados, alugados, do_plano: doPlano };
  }

  @Post(":jogo_id/play")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Jogar",
    description:
      "Exige login. Funciona para jogo comprado, com aluguel `ativo` ou incluso no plano de uma assinatura " +
      "`teste`, `ativa` ou `cancelada` (dentro do período). Sem acesso: aluguel `agendado` ou `expirado` → 403 " +
      "do aluguel (tem prioridade quando o jogo foi alugado); jogo de plano → 403 (assinatura pendente, jogo " +
      "fora do plano atual ou sem assinatura, com o menor plano que inclui o jogo); jogo fora de qualquer " +
      "plano, não comprado e nunca alugado → 404.",
  })
  @ApiParam({ name: "jogo_id", example: 20, description: "Id do jogo." })
  @ApiOkResponse({
    description: "Jogo iniciado.",
    type: PlayDto,
    example: { jogo: "Noite sem Lua", iniciado_em: "2026-12-07T15:00:00.000Z" },
  })
  @ApiForbiddenResponse({
    description: "Aluguel agendado ou expirado, ou jogo de plano sem acesso pela assinatura.",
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
      pendente: {
        summary: ACESSO_PENDENTE,
        value: { type: "about:blank", title: "Proibido", status: 403, detail: ACESSO_PENDENTE },
      },
      foraDoPlano: {
        summary: JOGO_DO_PREMIUM,
        value: { type: "about:blank", title: "Proibido", status: 403, detail: JOGO_DO_PREMIUM },
      },
      semAssinatura: {
        summary: ASSINE_BASICO,
        value: { type: "about:blank", title: "Proibido", status: 403, detail: ASSINE_BASICO },
      },
    },
  })
  @ApiNotFoundResponse({
    description: "O jogo não está na biblioteca, nunca foi alugado e não está em nenhum plano.",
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
