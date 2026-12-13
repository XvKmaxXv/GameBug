import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import {
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type AdminCustomUser,
  type AdminUsers,
  adminCustomUserSchema,
  adminUserCreateSchema,
  adminUsersSchema,
  MSG_ADMIN_USUARIO_FIXO,
  MSG_ADMIN_USUARIO_NAO_ENCONTRADO,
  MSG_ADMIN_USUARIO_REPETIDO,
  msgAdminPacoteDoUsuario,
} from "@gamebug/shared";
import type { CustomUser } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { PrismaService } from "../prisma/prisma.service";
import { CustomUsersService } from "../users/custom-users.service";
import { PROFILES } from "../users/profiles";
import { problem, SEM_LOGIN } from "./admin-docs";
import { AdminGuard } from "./admin.guard";
import { SemLimite } from "../rate-limit/login-limit.decorator";

class AdminUserCreateDto extends createZodDto(adminUserCreateSchema) {}
class AdminCustomUserDto extends createZodDto(adminCustomUserSchema) {}
class AdminUsersDto extends createZodDto(adminUsersSchema) {}

const USER_EXAMPLE: AdminCustomUser = {
  usuario: "cenario_1",
  pacote: "meu_pacote",
  criado_em: "2026-01-10T12:00:00.000Z",
  ultima_sessao: "2026-01-10T12:05:00.000Z",
};

@ApiTags("Admin")
@ApiCookieAuth("admin")
@UseGuards(AdminGuard)
@SemLimite()
@Controller("admin/users")
export class AdminUsersController {
  constructor(
    private readonly users: CustomUsersService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Usuários de teste e contas",
    description:
      "Os usuários de teste fixos (tipo e pacote), os próprios (por nome, com a última sessão: o início da " +
      "sessão mais recente com esse nome, inclusive de um usuário antigo com o mesmo nome) e as contas do " +
      "cadastro (mais novas primeiro). Os próprios não aparecem na lista de usuários do site.",
  })
  @ApiOkResponse({
    description: "Usuários fixos, próprios e contas.",
    type: AdminUsersDto,
    example: {
      fixos: [
        { usuario: "qa_user", tipo: "qa", pacote: null },
        { usuario: "checkout_bug_user", tipo: "fixed", pacote: "checkout" },
      ],
      proprios: [USER_EXAMPLE],
      contas: [{ email: "ana@exemplo.test", status: "ativa", criado_em: "2026-01-09T18:00:00.000Z" }],
    } satisfies AdminUsers,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  async list(): Promise<AdminUsers> {
    const [proprios, contas] = await Promise.all([
      this.users.list(),
      this.prisma.account.findMany({
        orderBy: [{ createdAt: "desc" }, { email: "asc" }],
        select: { email: true, status: true, createdAt: true },
      }),
    ]);
    const ultimas = await this.lastSessions(proprios.map((u) => u.username));
    return {
      fixos: Object.values(PROFILES).map((p) => ({ usuario: p.username, tipo: p.kind, pacote: p.pack })),
      proprios: proprios.map((u) => view(u, ultimas.get(u.username) ?? null)),
      contas: contas.map((c) => ({ email: c.email, status: c.status, criado_em: c.createdAt.toISOString() })),
    };
  }

  @Post()
  @ApiOperation({
    summary: "Criar usuário de teste próprio",
    description:
      "Cria um usuário que entra com a senha comum dos usuários de teste e recebe, a cada login, os bugs " +
      "atuais do pacote (fixo ou próprio). Não tem seed: a seed informada no login é ignorada.",
  })
  @ApiBody({
    type: AdminUserCreateDto,
    examples: {
      usuario: {
        summary: "Usuário num pacote próprio",
        value: { usuario: "cenario_1", pacote: "meu_pacote" },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Usuário criado (`ultima_sessao` é a do histórico com esse nome, se houver).",
    type: AdminCustomUserDto,
    example: { ...USER_EXAMPLE, ultima_sessao: null },
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiConflictResponse({
    description: "O nome é de um usuário fixo, do `admin` ou de outro usuário próprio.",
    type: ProblemDetailsDto,
    example: problem(409, MSG_ADMIN_USUARIO_REPETIDO),
  })
  @ApiUnprocessableEntityResponse({
    description:
      "Corpo inválido (nome fora do padrão: 3 a 30 caracteres, uma letra minúscula e depois minúsculas, dígitos ou `_`; campos ausentes ou a mais) ou pacote " +
      "inexistente (campo `pacote`).",
    type: ProblemDetailsDto,
    example: problem(422, msgAdminPacoteDoUsuario("nao_tem"), {
      errors: [{ campo: "pacote", mensagem: msgAdminPacoteDoUsuario("nao_tem") }],
    }),
  })
  async create(@Body() body: AdminUserCreateDto): Promise<AdminCustomUser> {
    const user = await this.users.create(body.usuario, body.pacote);
    return view(user, (await this.lastSessions([user.username])).get(user.username) ?? null);
  }

  @Delete(":usuario")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Excluir usuário de teste próprio",
    description:
      "Encerra as sessões abertas dele (motivo `usuario_removido`) e apaga o usuário. O histórico de " +
      "sessões continua.",
  })
  @ApiParam({ name: "usuario", description: "Nome do usuário próprio.", example: "cenario_1" })
  @ApiNoContentResponse({ description: "Usuário excluído." })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiForbiddenResponse({
    description: "O nome é de um usuário de teste fixo.",
    type: ProblemDetailsDto,
    example: problem(403, MSG_ADMIN_USUARIO_FIXO),
  })
  @ApiNotFoundResponse({
    description: "Não existe usuário próprio com esse nome.",
    type: ProblemDetailsDto,
    example: problem(404, MSG_ADMIN_USUARIO_NAO_ENCONTRADO),
  })
  async remove(@Param("usuario") usuario: string): Promise<void> {
    await this.users.remove(usuario);
  }

  /** Nome → início da sessão mais recente com esse nome (o histórico é por nome). */
  private async lastSessions(usernames: string[]): Promise<Map<string, Date>> {
    if (usernames.length === 0) return new Map();
    const rows = await this.prisma.testSession.groupBy({
      by: ["username"],
      where: { username: { in: usernames }, accountId: null },
      _max: { startedAt: true },
    });
    return new Map(rows.flatMap((r) => (r._max.startedAt ? [[r.username, r._max.startedAt] as const] : [])));
  }
}

function view(user: CustomUser, ultimaSessao: Date | null): AdminCustomUser {
  return {
    usuario: user.username,
    pacote: user.pack,
    criado_em: user.createdAt.toISOString(),
    ultima_sessao: ultimaSessao?.toISOString() ?? null,
  };
}
