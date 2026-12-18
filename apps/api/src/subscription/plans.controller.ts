import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type PlanInfo, planSchema } from "@gamebug/shared";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { OptionalSessionGuard } from "../sessions/optional-session.guard";
import { planosBase, SubscriptionService } from "./subscription.service";

class PlanDto extends createZodDto(planSchema) {}

/** Exemplo do Swagger tirado dos mesmos dados da rota (preços e jogos inclusos do catálogo). */
const PLANOS = planosBase();

@ApiTags("Assinatura")
@ApiBearerAuth("bearer")
@UseGuards(OptionalSessionGuard)
@Controller("plans")
export class PlansController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get()
  @ApiOperation({
    summary: "Listar os planos",
    description:
      "Rota aberta. Os 2 planos da assinatura, com o preço mensal em reais, o número de jogos inclusos (campo " +
      "`planos` do catálogo) e os dias do teste grátis. Com login, cada plano ganha `hoje` (o dia de Brasília do " +
      "relógio da sessão) e `teste_gratis_disponivel` (`true` enquanto a caixa de areia nunca assinou; o reset " +
      "devolve o direito). Com login, as renovações vencidas são processadas antes.",
  })
  @ApiOkResponse({
    description: "Os planos.",
    type: [PlanDto],
    examples: {
      visitante: { summary: "Sem login", value: PLANOS },
      logado: {
        summary: "Com login",
        value: PLANOS.map((p) => ({ ...p, hoje: "2026-12-05", teste_gratis_disponivel: true })),
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: "Token presente, mas vencido ou inválido.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  list(@Req() req: Request): Promise<PlanInfo[]> {
    return this.subscriptions.plans(req.session);
  }
}
