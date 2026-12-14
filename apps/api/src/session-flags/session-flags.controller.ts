import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { BUG_CATALOG } from "../bugs/bugs.module";
import { BugCatalog } from "../bugs/catalog";
import { frontendTokens } from "../bugs/opaque";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";

class SessionFlagsDto extends createZodDto(
  z.object({
    nonce: z.string().describe("Identificador de apresentação da sessão"),
    tokens: z.array(z.string()).length(32).describe("Chaves de apresentação"),
  }),
) {}

@ApiTags("Sistema")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("session")
export class SessionFlagsController {
  constructor(
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get("flags")
  @ApiOperation({
    summary: "Configuração de apresentação da sessão",
    description: "Configuração de apresentação da sessão, usada pelo site para montar a interface.",
  })
  @ApiOkResponse({
    description: "Configuração da sessão.",
    type: SessionFlagsDto,
    example: { nonce: "9f2c4e1a7b3d5f60", tokens: ["3fa2b1c0d9e8f7a6", "…"] },
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  flags(@CurrentSession() session: TestSession): { nonce: string; tokens: string[] } {
    // Uma sessão criada antes de um restart com BUGS_ENABLED=false ainda tem os bugs gravados: o valor
    // atual vence, como no `isActive` da API.
    const ativos = this.env.BUGS_ENABLED ? session : { ...session, activeBugs: [] };
    return { nonce: session.nonce, tokens: frontendTokens(ativos, this.catalog) };
  }
}
