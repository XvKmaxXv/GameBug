import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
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
  type AdminCustomPack,
  type AdminPacks,
  adminCustomPackSchema,
  adminPackCreateSchema,
  adminPacksSchema,
  adminPackUpdateSchema,
  MSG_ADMIN_PACOTE_FIXO,
  MSG_ADMIN_PACOTE_NAO_ENCONTRADO,
  MSG_ADMIN_PACOTE_REPETIDO,
  msgAdminBugInvalido,
  msgAdminBugRepetido,
  msgAdminPacoteEmUso,
} from "@gamebug/shared";
import type { CustomPack } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { BUG_PACKS, type BugPacks } from "../bugs/bugs.module";
import { CustomPacksService } from "../bugs/custom-packs.service";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { CustomUsersService } from "../users/custom-users.service";
import { PROFILES } from "../users/profiles";
import { problem, SEM_LOGIN } from "./admin-docs";
import { AdminGuard } from "./admin.guard";
import { SemLimite } from "../rate-limit/login-limit.decorator";

class AdminPackCreateDto extends createZodDto(adminPackCreateSchema) {}
class AdminPackUpdateDto extends createZodDto(adminPackUpdateSchema) {}
class AdminCustomPackDto extends createZodDto(adminCustomPackSchema) {}
class AdminPacksDto extends createZodDto(adminPacksSchema) {}

const PACK_EXAMPLE: AdminCustomPack = {
  nome: "meu_pacote",
  bugs: ["CAT_BUSCA_LENTA", "CHK_TOTAL_CENTAVO"],
  usuarios: ["cenario_1"],
  criado_em: "2026-01-10T12:00:00.000Z",
};

const BUGS_INVALIDOS = {
  description:
    "Corpo inválido: nome fora do padrão (3 a 30 caracteres: uma letra minúscula e depois minúsculas, dígitos ou `_`), lista vazia ou com mais de 74 bugs, " +
    "campos a mais, ou um bug repetido, inexistente ou fora do escopo de sessão (o primeiro, na ordem da lista).",
  type: ProblemDetailsDto,
  examples: {
    invalido: {
      summary: "Bug inexistente ou de escopo conta",
      value: problem(422, msgAdminBugInvalido("NAO_EXISTE"), {
        errors: [{ campo: "bugs", mensagem: msgAdminBugInvalido("NAO_EXISTE") }],
      }),
    },
    repetido: {
      summary: "Bug repetido",
      value: problem(422, msgAdminBugRepetido("CAT_BUSCA_LENTA"), {
        errors: [{ campo: "bugs", mensagem: msgAdminBugRepetido("CAT_BUSCA_LENTA") }],
      }),
    },
  },
};

const FIXO = {
  description: "O nome é de um pacote fixo (somente leitura).",
  type: ProblemDetailsDto,
  example: problem(403, MSG_ADMIN_PACOTE_FIXO),
};

const NAO_ENCONTRADO = {
  description: "Não existe pacote próprio com esse nome.",
  type: ProblemDetailsDto,
  example: problem(404, MSG_ADMIN_PACOTE_NAO_ENCONTRADO),
};

const NOME_PARAM = { name: "nome", description: "Nome do pacote próprio.", example: "meu_pacote" };

@ApiTags("Admin")
@ApiCookieAuth("admin")
@UseGuards(AdminGuard)
@SemLimite()
@Controller("admin/packs")
export class AdminPacksController {
  constructor(
    private readonly packs: CustomPacksService,
    private readonly users: CustomUsersService,
    @Inject(BUG_PACKS) private readonly fixedPacks: BugPacks,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Pacotes de bugs",
    description:
      "Os pacotes fixos (somente leitura, com o usuário de teste que os usa) e os pacotes próprios, por nome, " +
      "com os usuários próprios que os usam. Os bugs vêm ordenados.",
  })
  @ApiOkResponse({
    description: "Pacotes fixos e próprios.",
    type: AdminPacksDto,
    example: {
      fixos: [{ nome: "slow", usuario: "slow_user", bugs: ["CAT_AVALIACOES_LENTAS", "CAT_BUSCA_LENTA"] }],
      proprios: [PACK_EXAMPLE],
    } satisfies AdminPacks,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  async list(): Promise<AdminPacks> {
    const [proprios, usuarios] = await Promise.all([this.packs.list(), this.usersByPack()]);
    const donos = Object.values(PROFILES);
    return {
      fixos: Object.keys(this.fixedPacks).map((nome) => ({
        nome,
        usuario: donoDoPacote(donos, nome),
        bugs: [...this.fixedPacks[nome as keyof BugPacks]].sort(),
      })),
      proprios: proprios.map((p) => view(p, usuarios.get(p.name) ?? [])),
    };
  }

  @Post()
  @ApiOperation({
    summary: "Criar pacote próprio",
    description:
      "Cria um pacote com 1 a 74 bugs de escopo sessão, sem repetição (gravados ordenados). O nome é único " +
      "entre os fixos e os próprios.",
  })
  @ApiBody({
    type: AdminPackCreateDto,
    examples: {
      pacote: {
        summary: "Pacote com dois bugs",
        value: { nome: "meu_pacote", bugs: ["CHK_TOTAL_CENTAVO", "CAT_BUSCA_LENTA"] },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Pacote criado.",
    type: AdminCustomPackDto,
    example: { ...PACK_EXAMPLE, usuarios: [] },
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiConflictResponse({
    description: "Já existe um pacote (fixo ou próprio) com esse nome.",
    type: ProblemDetailsDto,
    example: problem(409, MSG_ADMIN_PACOTE_REPETIDO),
  })
  @ApiUnprocessableEntityResponse(BUGS_INVALIDOS)
  async create(@Body() body: AdminPackCreateDto): Promise<AdminCustomPack> {
    return view(await this.packs.create(body.nome, body.bugs), []);
  }

  @Put(":nome")
  @ApiOperation({
    summary: "Alterar pacote próprio",
    description:
      "Troca a lista de bugs do pacote. Vale no próximo login dos usuários dele; as sessões abertas mantêm " +
      "os bugs com que nasceram.",
  })
  @ApiParam(NOME_PARAM)
  @ApiBody({
    type: AdminPackUpdateDto,
    examples: { pacote: { summary: "Só um bug", value: { bugs: ["CAT_BUSCA_LENTA"] } } },
  })
  @ApiOkResponse({ description: "Pacote alterado.", type: AdminCustomPackDto, example: PACK_EXAMPLE })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiForbiddenResponse(FIXO)
  @ApiNotFoundResponse(NAO_ENCONTRADO)
  @ApiUnprocessableEntityResponse(BUGS_INVALIDOS)
  async update(@Param("nome") nome: string, @Body() body: AdminPackUpdateDto): Promise<AdminCustomPack> {
    const pack = await this.packs.update(nome, body.bugs);
    return view(pack, (await this.usersByPack()).get(pack.name) ?? []);
  }

  @Delete(":nome")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Excluir pacote próprio",
    description: "Exclui o pacote, se nenhum usuário próprio o usa.",
  })
  @ApiParam(NOME_PARAM)
  @ApiNoContentResponse({ description: "Pacote excluído." })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiForbiddenResponse(FIXO)
  @ApiNotFoundResponse(NAO_ENCONTRADO)
  @ApiConflictResponse({
    description: "Algum usuário próprio usa o pacote (o `detail` cita o primeiro em ordem alfabética).",
    type: ProblemDetailsDto,
    example: problem(409, msgAdminPacoteEmUso("cenario_1")),
  })
  async remove(@Param("nome") nome: string): Promise<void> {
    await this.packs.remove(nome);
  }

  /** Pacote → usuários próprios dele, em ordem alfabética. */
  private async usersByPack(): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    for (const u of await this.users.list()) map.set(u.pack, [...(map.get(u.pack) ?? []), u.username]);
    return map;
  }
}

/** O usuário de teste dono de um pacote fixo. Pacote fixo sem dono é erro de configuração (vira 500). */
function donoDoPacote(donos: readonly { pack: string | null; username: string }[], nome: string): string {
  const dono = donos.find((p) => p.pack === nome);
  if (!dono) throw new Error(`Pacote fixo sem usuário de teste: ${nome}`);
  return dono.username;
}

function view(pack: CustomPack, usuarios: string[]): AdminCustomPack {
  return { nome: pack.name, bugs: pack.bugs, usuarios, criado_em: pack.createdAt.toISOString() };
}
