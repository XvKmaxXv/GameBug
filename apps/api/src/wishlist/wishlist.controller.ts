import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { addWishlistSchema, reorderWishlistSchema, type WishlistItem } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { JOGO_NAO_ENCONTRADO } from "../catalog/catalog.service";
import { JA_NA_BIBLIOTECA } from "../commerce/cart.service";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { FORA_DA_LISTA, JA_NA_LISTA, LISTA_CHEIA, ORDEM_DIFERENTE } from "./rules";
import { WishlistService } from "./wishlist.service";

class AddWishlistDto extends createZodDto(addWishlistSchema) {}
class ReorderWishlistDto extends createZodDto(reorderWishlistSchema) {}

const PISTA: WishlistItem = {
  jogo_id: 11,
  slug: "pista-neon",
  nome: "Pista Neon",
  posicao: 1,
  preco: 39.9,
  preco_original: 59.9,
  em_promocao: true,
  adicionado_em: "2026-12-07T12:00:00.000Z",
};
const ESTRELA: WishlistItem = {
  jogo_id: 2,
  slug: "estrela-de-ferro",
  nome: "Estrela de Ferro",
  posicao: 2,
  preco: 100,
  preco_original: null,
  em_promocao: false,
  adicionado_em: "2026-12-07T12:05:00.000Z",
};

const problema = (status: number, title: string, detail: string) => ({
  summary: detail,
  value: { type: "about:blank", title, status, detail },
});
const conflito = (detail: string) => problema(409, "Conflito", detail);
const invalidoCampo = (campo: string, mensagem: string) => ({
  summary: mensagem,
  value: {
    type: "about:blank",
    title: "Dados inválidos",
    status: 422,
    detail: "Os dados enviados são inválidos.",
    errors: [{ campo, mensagem }],
  },
});
const ID_INVALIDO = invalidoCampo("jogo_id", "jogo_id precisa ser um número inteiro");

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Lista de desejos")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("wishlist")
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  @ApiOperation({
    summary: "Ver a lista de desejos",
    description:
      "Exige login. Os jogos na ordem da lista (`posicao` de 1 a N). `preco` é o vigente no relógio da " +
      "sessão; `preco_original` é o preço cheio, só quando o jogo está em promoção.",
  })
  @ApiOkResponse({ description: "A lista (vazia no início).", example: [PISTA, ESTRELA] })
  @unauthorized
  list(@CurrentSession() session: TestSession): Promise<WishlistItem[]> {
    return this.wishlist.list(session);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Adicionar um jogo à lista",
    description:
      "Exige login. O jogo entra no fim da lista. Jogo da biblioteca não entra; um jogo alugado pode entrar. " +
      "Cada jogo entra uma vez só e a lista guarda no máximo 30 jogos.",
  })
  @ApiBody({ type: AddWishlistDto, examples: { jogo: { value: { jogo_id: 11 } } } })
  @ApiCreatedResponse({ description: "Jogo adicionado; devolve o item.", example: PISTA })
  @ApiNotFoundResponse({
    description: "Jogo inexistente.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", JOGO_NAO_ENCONTRADO).value,
  })
  @ApiConflictResponse({
    description: "Jogo já comprado, já na lista ou lista cheia.",
    type: ProblemDetailsDto,
    examples: {
      naBiblioteca: conflito(JA_NA_BIBLIOTECA),
      naLista: conflito(JA_NA_LISTA),
      cheia: conflito(LISTA_CHEIA),
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` ausente ou não inteiro.",
    type: ProblemDetailsDto,
    examples: { validacao: ID_INVALIDO },
  })
  @unauthorized
  add(@Body() body: AddWishlistDto, @CurrentSession() session: TestSession): Promise<WishlistItem> {
    return this.wishlist.add(session, body.jogo_id);
  }

  @Put("order")
  @ApiOperation({
    summary: "Reordenar a lista",
    description:
      "Exige login. `jogo_ids` precisa ter exatamente os jogos da lista (nem a mais, nem a menos, sem repetir), " +
      "na nova ordem. Devolve a lista na ordem salva.",
  })
  @ApiBody({ type: ReorderWishlistDto, examples: { ordem: { value: { jogo_ids: [2, 11] } } } })
  @ApiOkResponse({
    description: "A lista na nova ordem.",
    example: [
      { ...ESTRELA, posicao: 1 },
      { ...PISTA, posicao: 2 },
    ],
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_ids` com um conjunto diferente da lista, ou fora do formato.",
    type: ProblemDetailsDto,
    examples: { outroConjunto: invalidoCampo("jogo_ids", ORDEM_DIFERENTE) },
  })
  @unauthorized
  reorder(@Body() body: ReorderWishlistDto, @CurrentSession() session: TestSession): Promise<WishlistItem[]> {
    return this.wishlist.reorder(session, body.jogo_ids);
  }

  @Delete(":jogo_id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Remover um jogo da lista",
    description: "Exige login. As posições dos demais voltam a 1..N.",
  })
  @ApiParam({ name: "jogo_id", example: 11, description: "Id numérico do jogo." })
  @ApiNoContentResponse({ description: "Jogo removido." })
  @ApiNotFoundResponse({
    description: "O jogo não está na lista.",
    type: ProblemDetailsDto,
    example: problema(404, "Não encontrado", FORA_DA_LISTA).value,
  })
  @ApiUnprocessableEntityResponse({
    description: "`jogo_id` não é um número inteiro.",
    type: ProblemDetailsDto,
    examples: { validacao: ID_INVALIDO },
  })
  @unauthorized
  async remove(@Param("jogo_id") jogoId: string, @CurrentSession() session: TestSession): Promise<void> {
    if (!/^\d+$/.test(jogoId) || !Number.isSafeInteger(Number(jogoId))) {
      throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "Os dados enviados são inválidos.", [
        { campo: "jogo_id", mensagem: "jogo_id precisa ser um número inteiro" },
      ]);
    }
    await this.wishlist.remove(session, Number(jogoId));
  }
}
