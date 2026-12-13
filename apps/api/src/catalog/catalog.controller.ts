import { Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type GameDetail,
  gameDetailSchema,
  type GamesPage,
  gamesPageSchema,
  gamesQuerySchema,
  type Home,
  homeSchema,
  type Option,
  optionSchema,
} from "@gamebug/shared";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { OptionalSessionGuard } from "../sessions/optional-session.guard";
import { CatalogService, JOGO_NAO_ENCONTRADO, LISTA_INDISPONIVEL } from "./catalog.service";
import { GENRES } from "./data/genres";
import { PLATFORMS } from "./data/platforms";

class GamesQueryDto extends createZodDto(gamesQuerySchema) {}
class GamesPageDto extends createZodDto(gamesPageSchema) {}
class GameDetailDto extends createZodDto(gameDetailSchema) {}
class HomeDto extends createZodDto(homeSchema) {}
class OptionListDto extends createZodDto(z.array(optionSchema)) {}

const RESUMO = {
  id: 2,
  slug: "estrela-de-ferro",
  nome: "Estrela de Ferro",
  generos: [{ id: "acao", nome: "Ação" }],
  plataformas: [{ id: "pc", nome: "PC" }],
  classificacao: "14",
  preco: 100,
  preco_promocional: null,
  em_promocao: false,
  nota: 4.5,
  total_avaliacoes: 6,
};

const tokenInvalido = ApiUnauthorizedResponse({
  description: "Token ou cookie de sessão presente, mas vencido ou inválido (sem token, a rota é aberta).",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});
const SESSAO_OPCIONAL =
  " Rota aberta: sem login, como visitante (promoções sempre ativas). Com login, valem o relógio da sessão e " +
  "as avaliações da sessão.";

const ROTA_ABERTA = " Rota aberta: não depende da sessão.";

@ApiTags("Catálogo")
@ApiBearerAuth("bearer")
@UseGuards(OptionalSessionGuard)
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("games")
  @ApiOperation({
    summary: "Listar jogos",
    description:
      "Busca (nome e descrição, sem diferenciar maiúsculas nem acentos), filtros (`genero` repetível = qualquer um, " +
      "`plataforma`, `preco_max` ≤ preço vigente, `plano` = `basico` ou `premium`: os jogos inclusos no plano), " +
      "ordem (desempate por nome A→Z) e paginação." +
      SESSAO_OPCIONAL,
  })
  @ApiOkResponse({
    description: "Uma página de jogos.",
    type: GamesPageDto,
    example: { itens: [RESUMO], pagina: 1, tamanho: 12, total: 40, total_paginas: 4 },
  })
  @ApiUnprocessableEntityResponse({ description: "Parâmetro inválido.", type: ProblemDetailsDto })
  @ApiServiceUnavailableResponse({
    description: "Listagem indisponível no momento; tente de novo.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Serviço indisponível", status: 503, detail: LISTA_INDISPONIVEL },
  })
  @tokenInvalido
  list(@Query() query: GamesQueryDto, @Req() req: Request): Promise<GamesPage> {
    return this.catalog.list(query, req.session);
  }

  @Get("games/:id")
  @ApiOperation({
    summary: "Detalhe de um jogo",
    description:
      "Aceita o id numérico ou o slug. `na_biblioteca` é `true` quando o jogo está na biblioteca da sessão " +
      "(sempre `false` sem login). `incluso_na_assinatura` é `true` quando a assinatura da sessão dá acesso ao " +
      "jogo (`teste`, `ativa` ou `cancelada` dentro do período, com o jogo no plano; sempre `false` sem login)." +
      SESSAO_OPCIONAL,
  })
  @ApiParam({ name: "id", example: "estrela-de-ferro" })
  @ApiOkResponse({
    description: "O jogo.",
    type: GameDetailDto,
    example: {
      ...RESUMO,
      descricao: "Pilote um robô remendado com sucata...",
      lancamento: "2024-11-02T00:00:00.000Z",
      aluguel: { dias_3: 14.9, dias_7: 24.9, dias_14: 39.9 },
      planos: [],
      promocao_termina_em: null,
      destaque: false,
      na_biblioteca: false,
      incluso_na_assinatura: false,
    },
  })
  @ApiNotFoundResponse({
    description: "Jogo inexistente.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Não encontrado", status: 404, detail: JOGO_NAO_ENCONTRADO },
  })
  @tokenInvalido
  detail(@Param("id") id: string, @Req() req: Request): Promise<GameDetail> {
    return this.catalog.detail(id, req.session);
  }

  @Get("home")
  @ApiOperation({
    summary: "Vitrine da home",
    description:
      "Destaques (5), jogos em promoção agora (por menor preço) e os 6 mais bem avaliados." + SESSAO_OPCIONAL,
  })
  @ApiOkResponse({
    description: "As três listas da home.",
    type: HomeDto,
    example: { destaques: [RESUMO], em_promocao: [], mais_bem_avaliados: [RESUMO] },
  })
  @tokenInvalido
  home(@Req() req: Request): Promise<Home> {
    return this.catalog.home(req.session);
  }

  @Get("genres")
  @ApiOperation({ summary: "Gêneros", description: "Opções do filtro de gênero." + ROTA_ABERTA })
  @ApiOkResponse({
    description: "Os 8 gêneros.",
    type: OptionListDto,
    example: [{ id: "acao", nome: "Ação" }],
  })
  @tokenInvalido
  genres(): Option[] {
    return GENRES.map((g) => ({ ...g }));
  }

  @Get("platforms")
  @ApiOperation({ summary: "Plataformas", description: "Opções do filtro de plataforma." + ROTA_ABERTA })
  @ApiOkResponse({
    description: "As 4 plataformas.",
    type: OptionListDto,
    example: [{ id: "pc", nome: "PC" }],
  })
  @tokenInvalido
  platforms(): Option[] {
    return PLATFORMS.map((p) => ({ ...p }));
  }
}
