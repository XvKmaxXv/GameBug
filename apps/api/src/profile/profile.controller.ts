import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { type Profile, profileSchema, updateProfileSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { DADOS_INVALIDOS } from "../commerce/cards";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { ProfileService } from "./profile.service";
import { BIO_LONGA, NOME_EXIBICAO_INVALIDO, PREFERENCIA_INVALIDA } from "./rules";

class ProfileDto extends createZodDto(profileSchema) {}
class UpdateProfileDto extends createZodDto(updateProfileSchema) {}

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
  constructor(private readonly profile: ProfileService) {}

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
}
