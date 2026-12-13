import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import {
  type AdminSchema,
  type AdminScreens,
  adminSchemaSchema,
  adminScreensSchema,
  LOCATOR_POLICY,
} from "@gamebug/shared";
import { createZodDto } from "nestjs-zod";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SEM_LOGIN } from "./admin-docs";
import { AdminGuard } from "./admin.guard";
import { SCHEMA_EXAMPLES } from "./schema-examples";
import { connectionInfo, schemaTables } from "./schema-info";
import { SemLimite } from "../rate-limit/login-limit.decorator";

class AdminScreensDto extends createZodDto(adminScreensSchema) {}
class AdminSchemaDto extends createZodDto(adminSchemaSchema) {}

@ApiTags("Admin")
@ApiCookieAuth("admin")
@UseGuards(AdminGuard)
@SemLimite()
@Controller("admin")
export class AdminMetaController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get("screens")
  @ApiOperation({
    summary: "Telas e localizadores",
    description:
      "A política de localizadores do site: cada tela tem `data-testid` (`com_testid`) ou nenhum " +
      "(`sem_nada`, só roles, labels e textos). As telas do admin ficam fora: todas têm `data-testid`.",
  })
  @ApiOkResponse({
    description: "As telas, na ordem do registro.",
    type: AdminScreensDto,
    example: {
      telas: [
        { rota: "/login", classificacao: "com_testid" },
        { rota: "/checkout", classificacao: "sem_nada" },
      ],
    } satisfies AdminScreens,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  screens(): AdminScreens {
    return {
      telas: Object.entries(LOCATOR_POLICY).map(([rota, classificacao]) => ({ rota, classificacao })),
    };
  }

  @Get("schema")
  @ApiOperation({
    summary: "Esquema do banco",
    description:
      "As tabelas do banco (menos `_prisma_migrations`), por nome, com as colunas na ordem da tabela: " +
      "tipo, se aceita nulo e o padrão, do PostgreSQL, e a descrição dos comentários do schema.prisma. " +
      "Traz também a conexão (sem a senha) e consultas de exemplo.",
  })
  @ApiOkResponse({
    description: "O esquema.",
    type: AdminSchemaDto,
    example: {
      tabelas: [
        {
          nome: "test_sessions",
          descricao:
            "Sessão de teste: criada a cada login. Guarda o gabarito (bugs ativos) e o relógio próprio.",
          colunas: [
            {
              nome: "active_bugs",
              tipo: "text[]",
              nulo: true,
              padrao: null,
              descricao: "Gabarito da sessão. Nunca é exposto fora do admin.",
            },
          ],
        },
      ],
      conexao: {
        host: "db",
        porta: 5432,
        banco: "gamebug",
        comando: "docker compose exec db psql -U gamebug -d gamebug",
      },
      exemplos: [SCHEMA_EXAMPLES[0]!],
    } satisfies AdminSchema,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  async schema(): Promise<AdminSchema> {
    return {
      tabelas: await schemaTables(this.prisma),
      conexao: connectionInfo(this.env.DATABASE_URL),
      exemplos: SCHEMA_EXAMPLES.map((e) => ({ ...e })),
    };
  }
}
