import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  createReviewSchema,
  type Review,
  reviewSchema,
  type ReviewsPage,
  reviewsPageSchema,
  reviewsQuerySchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { OptionalSessionGuard } from "../sessions/optional-session.guard";
import { JOGO_NAO_ENCONTRADO } from "./catalog.service";
import { JA_AVALIOU, ReviewsService } from "./reviews.service";

class ReviewsQueryDto extends createZodDto(reviewsQuerySchema) {}
class CreateReviewDto extends createZodDto(createReviewSchema) {}
class ReviewDto extends createZodDto(reviewSchema) {}
class ReviewsPageDto extends createZodDto(reviewsPageSchema) {}

const EXEMPLO: Review = {
  id: "fixa-7",
  autor: "Bia Rocha",
  nota: 5,
  comentario: "Simplesmente incrível, joguei até de madrugada.",
  data: "2025-04-12T12:00:00.000Z",
  da_sessao: false,
};
const notFound = ApiNotFoundResponse({
  description: "Jogo inexistente.",
  type: ProblemDetailsDto,
  example: { type: "about:blank", title: "Não encontrado", status: 404, detail: JOGO_NAO_ENCONTRADO },
});
const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Catálogo")
@ApiBearerAuth("bearer")
@Controller("games/:id/reviews")
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  @UseGuards(OptionalSessionGuard)
  @ApiOperation({
    summary: "Avaliações de um jogo",
    description:
      "Avaliações fixas e, com login, as da sessão atual, da mais recente para a mais antiga (padrão: 5 por página). " +
      "Rota aberta; token vencido ou inválido responde 401.",
  })
  @ApiParam({ name: "id", example: "estrela-de-ferro" })
  @ApiOkResponse({
    description: "Uma página de avaliações.",
    type: ReviewsPageDto,
    example: { itens: [EXEMPLO], pagina: 1, tamanho: 5, total: 6, total_paginas: 2 },
  })
  @notFound
  @unauthorized
  list(@Param("id") id: string, @Query() query: ReviewsQueryDto, @Req() req: Request): Promise<ReviewsPage> {
    return this.reviews.list(id, query.pagina, query.tamanho, req.session);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CurrentSessionGuard)
  @ApiOperation({
    summary: "Avaliar um jogo",
    description:
      "Exige login. Uma avaliação por sessão por jogo: nota inteira de 1 a 5 e comentário de 1 a 500 caracteres. " +
      "A avaliação fica na caixa de areia da sessão (só ela vê; o reset apaga) e entra na nota média dela.",
  })
  @ApiParam({ name: "id", example: "estrela-de-ferro" })
  @ApiBody({
    type: CreateReviewDto,
    examples: { avaliacao: { value: { nota: 4, comentario: "Muito divertido!" } } },
  })
  @ApiCreatedResponse({
    description: "Avaliação criada.",
    type: ReviewDto,
    example: { ...EXEMPLO, id: "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b", autor: "qa_user", da_sessao: true },
  })
  @ApiConflictResponse({
    description: "Já avaliou este jogo nesta sessão.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Conflito", status: 409, detail: JA_AVALIOU },
  })
  @ApiUnprocessableEntityResponse({ description: "Nota ou comentário inválidos.", type: ProblemDetailsDto })
  @notFound
  @unauthorized
  create(
    @Param("id") id: string,
    @Body() body: CreateReviewDto,
    @CurrentSession() session: TestSession,
  ): Promise<Review> {
    return this.reviews.create(id, body, session);
  }
}
