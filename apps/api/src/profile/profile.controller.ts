import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  DIRECAO_HISTORICO_INVALIDA,
  type HistoryPage,
  historyPageSchema,
  historyQuerySchema,
  ORDEM_HISTORICO_INVALIDA,
  type Profile,
  profileSchema,
  updateProfileSchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Response } from "express";
import { createZodDto } from "nestjs-zod";
import { DADOS_INVALIDOS } from "../commerce/cards";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { AvatarUploadInterceptor } from "./avatar-upload.interceptor";
import { HistoryService } from "./history.service";
import { ProfileService } from "./profile.service";
import {
  ARQUIVO_AUSENTE,
  AVATAR_GRANDE,
  AVATAR_TIPO_INVALIDO,
  BIO_LONGA,
  ENVIO_GRANDE_DEMAIS,
  NOME_EXIBICAO_INVALIDO,
  PREFERENCIA_INVALIDA,
  SEM_AVATAR,
} from "./rules";

class ProfileDto extends createZodDto(profileSchema) {}
class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
class HistoryQueryDto extends createZodDto(historyQuerySchema) {}
class HistoryPageDto extends createZodDto(historyPageSchema) {}

const HISTORICO: HistoryPage = {
  itens: [
    {
      data: "2026-12-07T15:00:00.000Z",
      tipo: "lista_desejos",
      numero: null,
      descricao: "Adicionou Pista Neon",
      valor: null,
      status: null,
    },
    {
      data: "2026-12-06T15:00:00.000Z",
      tipo: "pedido",
      numero: "GB-0003",
      descricao: "Reino de Quartzo, Noite sem Lua",
      valor: 31.8,
      status: "pago",
    },
    {
      data: "2026-12-05T03:00:00.000Z",
      tipo: "assinatura",
      numero: "AS-0001",
      descricao: "Assinatura — plano Básico",
      valor: 29.9,
      status: "aprovada",
    },
  ],
  pagina: 1,
  por_pagina: 10,
  total: 3,
  total_paginas: 1,
};

const PERFIL: Profile = {
  usuario: "qa_user",
  email: null,
  nome_exibicao: "Ana QA",
  bio: "Testo tudo.",
  tem_avatar: false,
  membro_desde: "2026-12-07T12:00:00.000Z",
  preferencias: { ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false },
  contagem: { biblioteca: 3, lista_desejos: 0, pedidos: 3 },
};

const invalido = (campo: string, mensagem: string) => ({
  summary: mensagem,
  value: {
    type: "about:blank",
    title: "Dados inválidos",
    status: 422,
    detail: DADOS_INVALIDOS,
    errors: [{ campo, mensagem }],
  },
});

@ApiTags("Perfil")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("profile")
export class ProfileController {
  constructor(
    private readonly profile: ProfileService,
    private readonly history: HistoryService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Ver o perfil",
    description:
      "Exige login. `usuario` é o nome de usuário (usuários de teste) ou null; `email` é o e-mail da conta " +
      "do cadastro ou null. `nome_exibicao` começa igual ao nome de usuário (ou aos 40 primeiros caracteres " +
      "do nome do cadastro); `bio` começa vazia. Preferências padrão: `ofertas_email` false, `avisos` true, " +
      "`esconder_18` false, `perfil_publico` false. `contagem.biblioteca` conta os jogos distintos da " +
      "biblioteca (comprados, aluguéis ativos e jogos do plano com acesso). O reset dos dados de teste volta " +
      "tudo ao padrão.",
  })
  @ApiOkResponse({ description: "O perfil da sessão.", type: ProfileDto, example: PERFIL })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  get(@CurrentSession() session: TestSession): Promise<Profile> {
    return this.profile.get(session);
  }

  @Get("history")
  @ApiOperation({
    summary: "Histórico da conta",
    description:
      "Exige login. Reúne os pedidos (`GB-XXXX`, valor total e status como em `/api/orders`), as cobranças " +
      "da assinatura (`AS-XXXX`, `aprovada` ou `recusada`) e cada adição à lista de desejos (sem número, " +
      "valor nem status; a linha continua mesmo que o jogo saia da lista). 10 linhas por página. " +
      "`ordem` = `data` (padrão) ou `valor`; `direcao` = `desc` (padrão) ou `asc`. Ordenar por valor deixa " +
      "as linhas sem valor por último nos dois sentidos; empate vai para a data decrescente. `pagina` acima " +
      "da última responde 200 com `itens` vazio. Usuários de teste começam com 3 linhas; contas do cadastro, com 0.",
  })
  @ApiOkResponse({ description: "Uma página do histórico.", type: HistoryPageDto, example: HISTORICO })
  @ApiUnprocessableEntityResponse({
    description: "`pagina` inválida, `ordem` diferente de data/valor ou `direcao` diferente de desc/asc.",
    type: ProblemDetailsDto,
    examples: {
      pagina: invalido("pagina", "pagina precisa ser no mínimo 1"),
      ordem: invalido("ordem", ORDEM_HISTORICO_INVALIDA),
      direcao: invalido("direcao", DIRECAO_HISTORICO_INVALIDA),
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  historico(@CurrentSession() session: TestSession, @Query() query: HistoryQueryDto): Promise<HistoryPage> {
    return this.history.page(session, query);
  }

  @Patch()
  @ApiOperation({
    summary: "Atualizar o perfil",
    description:
      "Exige login. Todos os campos são opcionais; `preferencias` aceita só as chaves que mudam. " +
      "`nome_exibicao`: de 2 a 40 caracteres depois de tirar os espaços das pontas. `bio`: até 160 " +
      "caracteres. Com `esconder_18` ligado, `GET /api/games` e `GET /api/home` não trazem jogos com " +
      "classificação 18 para esta sessão (o detalhe do jogo continua abrindo).",
  })
  @ApiBody({
    type: UpdateProfileDto,
    examples: {
      dados: { summary: "Nome e bio", value: { nome_exibicao: "Ana QA", bio: "Testo tudo." } },
      preferencia: { summary: "Uma preferência", value: { preferencias: { esconder_18: true } } },
    },
  })
  @ApiOkResponse({ description: "O perfil atualizado.", type: ProfileDto, example: PERFIL })
  @ApiUnprocessableEntityResponse({
    description: "Nome fora de 2 a 40 caracteres, bio acima de 160 ou preferência que não é true/false.",
    type: ProblemDetailsDto,
    examples: {
      nome: invalido("nome_exibicao", NOME_EXIBICAO_INVALIDO),
      bio: invalido("bio", BIO_LONGA),
      preferencia: invalido("preferencias.avisos", PREFERENCIA_INVALIDA),
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  update(@CurrentSession() session: TestSession, @Body() body: UpdateProfileDto): Promise<Profile> {
    return this.profile.update(session, body);
  }

  @Post("avatar")
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(AvatarUploadInterceptor)
  @ApiOperation({
    summary: "Enviar a foto de perfil",
    description:
      "Exige login. Corpo `multipart/form-data` com o arquivo no campo `arquivo`. PNG, JPEG ou WebP, " +
      "reconhecidos pelo conteúdo do arquivo (o nome e o Content-Type informados não valem), até 1 MB " +
      "(1.048.576 bytes); o tamanho é conferido antes do tipo. Enviar de novo troca a foto. Corpos acima de " +
      "10 MB respondem 413. Devolve o perfil atualizado (`tem_avatar` true).",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["arquivo"],
      properties: {
        arquivo: { type: "string", format: "binary", description: "PNG, JPEG ou WebP de até 1 MB." },
      },
    },
  })
  @ApiOkResponse({
    description: "O perfil com `tem_avatar` true.",
    type: ProfileDto,
    example: { ...PERFIL, tem_avatar: true },
  })
  @ApiPayloadTooLargeResponse({
    description: "Corpo acima de 10 MB.",
    type: ProblemDetailsDto,
    example: {
      type: "about:blank",
      title: "Conteúdo grande demais",
      status: 413,
      detail: ENVIO_GRANDE_DEMAIS,
    },
  })
  @ApiUnprocessableEntityResponse({
    description: "Sem arquivo, arquivo acima de 1 MB ou que não é PNG, JPEG nem WebP.",
    type: ProblemDetailsDto,
    examples: {
      semArquivo: invalido("arquivo", ARQUIVO_AUSENTE),
      grande: invalido("arquivo", AVATAR_GRANDE),
      tipo: invalido("arquivo", AVATAR_TIPO_INVALIDO),
    },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  setAvatar(
    @CurrentSession() session: TestSession,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<Profile> {
    return this.profile.setAvatar(session, file);
  }

  @Get("avatar")
  @ApiOperation({
    summary: "Baixar a foto de perfil",
    description:
      "Exige login. Devolve a imagem enviada, com o tipo detectado no envio e `Cache-Control: no-store`.",
  })
  @ApiProduces("image/png", "image/jpeg", "image/webp")
  @ApiOkResponse({
    description: "Os bytes da imagem.",
    content: {
      "image/png": { schema: { type: "string", format: "binary" } },
      "image/jpeg": { schema: { type: "string", format: "binary" } },
      "image/webp": { schema: { type: "string", format: "binary" } },
    },
  })
  @ApiNotFoundResponse({
    description: "A sessão não tem foto de perfil.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Não encontrado", status: 404, detail: SEM_AVATAR },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  async getAvatar(
    @CurrentSession() session: TestSession,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { mime, bytes } = await this.profile.getAvatar(session);
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "no-store");
    return new StreamableFile(bytes);
  }

  @Delete("avatar")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Remover a foto de perfil",
    description: "Exige login. Responde 204 também quando não havia foto.",
  })
  @ApiNoContentResponse({ description: "Foto removida (ou já não existia)." })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  deleteAvatar(@CurrentSession() session: TestSession): Promise<void> {
    return this.profile.deleteAvatar(session);
  }
}
