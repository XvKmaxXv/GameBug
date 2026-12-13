import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type AdminBug,
  type AdminBugs,
  type AdminChaos,
  adminBugsSchema,
  adminChaosQuerySchema,
  adminChaosSchema,
} from "@gamebug/shared";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { problem, SEM_LOGIN } from "./admin-docs";
import { AdminBugsService } from "./admin-bugs.service";
import { AdminGuard } from "./admin.guard";
import { SemLimite } from "../rate-limit/login-limit.decorator";

class AdminBugsDto extends createZodDto(adminBugsSchema) {}
class AdminChaosDto extends createZodDto(adminChaosSchema) {}
class AdminChaosQueryDto extends createZodDto(adminChaosQuerySchema) {}

const BUG_EXAMPLE: AdminBug = {
  codigo: "CAT_TOTAL_ERRADO",
  area: "catalogo",
  tipo: "api",
  severidade: "media",
  descricao:
    "O campo total da listagem vem com 1 a menos (mínimo 0), e total_paginas é calculado do total errado.",
  sintoma: "Catálogo: total de jogos da listagem incorreto",
  frontend: false,
  escopo: "sessao",
  pacotes: [],
};

@ApiTags("Admin")
@ApiCookieAuth("admin")
@UseGuards(AdminGuard)
@SemLimite()
@Controller("admin")
export class AdminBugsController {
  constructor(private readonly bugs: AdminBugsService) {}

  @Get("bugs")
  @ApiOperation({
    summary: "Catálogo de bugs",
    description:
      "Todos os bugs do catálogo, por código, com área, tipo, severidade, descrição, sintoma, escopo e os " +
      "pacotes que os contêm (os fixos, depois os próprios). Traz também as seeds do `chaos_user` que " +
      "sorteiam os bugs fora de qualquer pacote; elas só valem com `CHAOS_BUG_COUNT` igual a 5 (`valem`).",
  })
  @ApiOkResponse({
    description: "O catálogo.",
    type: AdminBugsDto,
    example: {
      total: 76,
      sorteaveis: 74,
      itens: [BUG_EXAMPLE],
      seeds_conhecidas: {
        valem: true,
        chaos_bug_count: 5,
        itens: [{ codigo: "CAT_TOTAL_ERRADO", seed: "cat-0005" }],
      },
    } satisfies AdminBugs,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  list(): Promise<AdminBugs> {
    return this.bugs.list();
  }

  @Get("chaos")
  @ApiOperation({
    summary: "Prévia do sorteio do chaos_user",
    description:
      "O que o `chaos_user` recebe ao entrar com a seed: os bugs sorteados (`CHAOS_BUG_COUNT` entre os " +
      "sorteáveis) e as surpresas, em segundos desde o login. Com `BUGS_ENABLED=false` o login não dá " +
      "bugs, mas a prévia mostra o sorteio mesmo assim (`bugs_enabled` avisa).",
  })
  @ApiQuery({
    name: "seed",
    description: "Seed do login (1 a 32 caracteres: letras, números, _ e -).",
    example: "cat-0005",
  })
  @ApiOkResponse({
    description: "O sorteio da seed.",
    type: AdminChaosDto,
    example: {
      seed: "cat-0005",
      chaos_bug_count: 5,
      bugs_enabled: true,
      bugs: [BUG_EXAMPLE],
      surpresas: [
        { tipo: "lentidao", aviso_segundos: null, inicio_segundos: 240, fim_segundos: 255, atraso_ms: 3000 },
      ],
    } satisfies AdminChaos,
  })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  @ApiUnprocessableEntityResponse({
    description: "Seed ausente ou fora do formato.",
    type: ProblemDetailsDto,
    example: problem(422, "Os dados enviados são inválidos.", {
      errors: [
        {
          campo: "seed",
          mensagem: "Seed inválida: use de 1 a 32 caracteres entre letras, números, '_' e '-'.",
        },
      ],
    }),
  })
  chaos(@Query() query: AdminChaosQueryDto): Promise<AdminChaos> {
    return this.bugs.chaos(query.seed);
  }
}
