import { Controller, Get, HttpStatus, Param, Query, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type AdminSessionDetail,
  type AdminSessionPage,
  type AdminSessionRow,
  adminSessionDetailSchema,
  adminSessionPageSchema,
  adminSessionsQuerySchema,
  MOTIVO_ADMIN_DATAS_INVERTIDAS,
  MSG_ADMIN_DATAS_INVERTIDAS,
  MSG_ADMIN_SESSAO_NAO_ENCONTRADA,
} from "@gamebug/shared";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { problem, SEM_LOGIN } from "./admin-docs";
import { AdminGuard } from "./admin.guard";
import { AdminSessionsService } from "./admin-sessions.service";
import { SemLimite } from "../rate-limit/login-limit.decorator";

class AdminSessionPageDto extends createZodDto(adminSessionPageSchema) {}
class AdminSessionDetailDto extends createZodDto(adminSessionDetailSchema) {}

const ROW_EXAMPLE: AdminSessionRow = {
  id: "6f1c2a9e-3b7d-4e21-9a55-0c8d1e2f3a4b",
  usuario: "chaos_user",
  inicio: "2026-03-10T12:00:00.000Z",
  ultimo_acesso: "2026-03-10T12:20:00.000Z",
  seed: "cat-0005",
  bugs: 5,
  status: "encerrada",
  motivo: "inatividade",
};

const DETAIL_EXAMPLE: AdminSessionDetail = {
  ...ROW_EXAMPLE,
  tipo_usuario: "chaos",
  deslocamento_segundos: 266400,
  deslocamento_login_segundos: 0,
  bugs_sessao: [
    {
      codigo: "CAT_TOTAL_ERRADO",
      area: "catalogo",
      tipo: "api",
      severidade: "media",
      descricao:
        "O campo total da listagem vem com 1 a menos (mínimo 0), e total_paginas é calculado do total errado.",
      sintoma: "Catálogo: total de jogos da listagem incorreto",
      frontend: false,
      area_exercitada: true,
    },
  ],
  bugs_conta: [],
  areas: [
    { area: "autenticacao", primeira_vez: "2026-03-10T12:00:00.000Z" },
    { area: "catalogo", primeira_vez: "2026-03-10T12:01:00.000Z" },
  ],
  incidentes: [
    {
      tipo: "lentidao",
      origem: "comando",
      inicio: "2026-03-10T12:05:00.000Z",
      fim: "2026-03-10T12:05:05.000Z",
      status: "encerrado",
    },
  ],
  eventos: [
    {
      tipo: "clock_advance",
      real_em: "2026-03-10T12:10:00.000Z",
      relogio_sessao_em: "2026-03-13T14:10:00.000Z",
      dados: { segundos: 266400, afeta_login: false },
    },
  ],
  reproduzir: "Entre como `chaos_user` com a seed `cat-0005`.",
};

@ApiTags("Admin")
@ApiCookieAuth("admin")
@UseGuards(AdminGuard)
@SemLimite()
@Controller("admin/sessions")
export class AdminSessionsController {
  constructor(private readonly sessions: AdminSessionsService) {}

  @Get()
  @ApiOperation({
    summary: "Sessões de teste",
    description:
      "Todas as sessões de teste, mais novas primeiro (início desc, depois id), 20 por página. `usuario` e " +
      "`seed` são exatos (`usuario` também acha a sessão de uma conta pelo e-mail). `de` e `ate` são dias " +
      "inclusivos (AAAA-MM-DD) no horário de Brasília, sobre o início da sessão em hora real. O status segue " +
      "as regras corretas da Etapa 1 (revogação, inatividade e duração máxima no relógio do login), sem " +
      "olhar bugs; o motivo calculado não é gravado.",
  })
  @ApiQuery({ name: "usuario", required: false, description: "Usuário ou e-mail exato.", example: "qa_user" })
  @ApiQuery({ name: "seed", required: false, description: "Seed exata.", example: "cat-0005" })
  @ApiQuery({ name: "de", required: false, description: "Primeiro dia (Brasília).", example: "2026-03-09" })
  @ApiQuery({ name: "ate", required: false, description: "Último dia (Brasília).", example: "2026-03-10" })
  @ApiQuery({ name: "pagina", required: false, description: "A partir de 1 (padrão 1).", example: 1 })
  @ApiOkResponse({
    description: "Uma página de sessões.",
    type: AdminSessionPageDto,
    example: { itens: [ROW_EXAMPLE], pagina: 1, por_pagina: 20, total: 1 } satisfies AdminSessionPage,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiUnprocessableEntityResponse({
    description:
      "Filtro inválido (data que não existe, seed fora do padrão, página menor que 1) ou `de` depois de `ate`.",
    type: ProblemDetailsDto,
    example: problem(422, MSG_ADMIN_DATAS_INVERTIDAS, {
      errors: [{ campo: "de", mensagem: MSG_ADMIN_DATAS_INVERTIDAS }],
    }),
  })
  list(@Query() query: Record<string, unknown>): Promise<AdminSessionPage> {
    // Validação à mão (e não pelo DTO) para o `de` depois de `ate` ter o seu próprio `detail`.
    const parsed = adminSessionsQuerySchema.safeParse(query);
    if (!parsed.success) {
      const { issues } = parsed.error;
      const errors = issues.map((i) => ({
        campo: i.path.join(".") || "(query)",
        mensagem: i.message,
      }));
      const invertidas =
        issues.length === 1 &&
        issues[0]!.code === "custom" &&
        issues[0]!.params?.motivo === MOTIVO_ADMIN_DATAS_INVERTIDAS;
      throw new ProblemException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        invertidas ? MSG_ADMIN_DATAS_INVERTIDAS : "Os dados enviados são inválidos.",
        errors,
      );
    }
    return this.sessions.list(parsed.data);
  }

  @Get(":id")
  @ApiOperation({
    summary: "Detalhe de uma sessão",
    description:
      "O cabeçalho da lista, mais: os deslocamentos dos relógios da sessão e do login; os bugs da sessão e, " +
      "nas contas do cadastro, os da conta, cada um com `area_exercitada` (a sessão fez alguma requisição " +
      "da área do bug; o login conta para `autenticacao`); a primeira vez de cada área (hora real); os " +
      "incidentes; os resets da caixa de areia e as mudanças de relógio (hora real e relógio da sessão); e " +
      "como reproduzir a sessão.",
  })
  @ApiParam({ name: "id", description: "Id da sessão (UUID).", example: ROW_EXAMPLE.id })
  @ApiOkResponse({ description: "A sessão.", type: AdminSessionDetailDto, example: DETAIL_EXAMPLE })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiNotFoundResponse({
    description: "Não existe sessão com esse id (ou o id não é um UUID).",
    type: ProblemDetailsDto,
    example: problem(404, MSG_ADMIN_SESSAO_NAO_ENCONTRADA),
  })
  detail(@Param("id") id: string): Promise<AdminSessionDetail> {
    return this.sessions.detail(id);
  }
}
