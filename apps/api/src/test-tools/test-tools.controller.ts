import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { type ClockState, clockAdvanceSchema, clockStateSchema } from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { advance, InvalidClockAdvanceError, now } from "../clock/clock";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { SandboxRegistry } from "../sandbox/sandbox.registry";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { SessionsService } from "../sessions/sessions.service";

const AVANCO_INVALIDO = "Avanço inválido: informe um valor positivo de até 3650 dias no total.";

class ClockAdvanceDto extends createZodDto(clockAdvanceSchema) {}
class ClockStateDto extends createZodDto(clockStateSchema) {}
class SandboxResetDto extends createZodDto(z.object({ resetado: z.literal(true) })) {}

const CLOCK_EXAMPLE: ClockState = {
  agora: "2026-01-18T14:00:00.000Z",
  deslocamento_segundos: 8 * 86400,
  deslocamento_login_segundos: 0,
};

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

function clockState(session: TestSession): ClockState {
  return {
    agora: now(session).toISOString(),
    deslocamento_segundos: session.clockOffsetSeconds,
    deslocamento_login_segundos: session.authClockOffsetSeconds,
  };
}

@ApiTags("Ferramentas de teste")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("test")
export class TestToolsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly sandbox: SandboxRegistry,
  ) {}

  @Get("clock")
  @ApiOperation({
    summary: "Hora atual da sessão",
    description:
      "Devolve a hora atual segundo o relógio de teste da sessão e o deslocamento em relação à hora real. " +
      "Toda regra de negócio com data (aluguel, assinatura, expiração) usa esta hora.",
  })
  @ApiOkResponse({ description: "Hora da sessão.", type: ClockStateDto, example: CLOCK_EXAMPLE })
  @unauthorized
  getClock(@CurrentSession() session: TestSession): ClockState {
    return clockState(session);
  }

  @Post("clock/advance")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Avança o relógio da sessão",
    description:
      "Avança o relógio de teste do produto só desta sessão, em dias, horas e minutos (inteiros, não negativos e com total maior que zero). " +
      "Os avanços se acumulam, até 3650 dias no total. O relógio só anda para frente: para voltar, use o reset. " +
      "Avançar o relógio do produto não desloga. Com `afeta_login: true`, avança também o relógio do login, que conta " +
      "a validade do token de acesso (15 min), a inatividade (30 min) e a duração máxima da sessão (2 h).",
  })
  @ApiBody({
    type: ClockAdvanceDto,
    examples: {
      oitoDias: { summary: "8 dias", value: { dias: 8 } },
      combinado: { summary: "1 dia, 2 horas e 30 minutos", value: { dias: 1, horas: 2, minutos: 30 } },
      inatividade: { summary: "Testar a inatividade do login", value: { minutos: 31, afeta_login: true } },
    },
  })
  @ApiOkResponse({ description: "Relógio avançado.", type: ClockStateDto, example: CLOCK_EXAMPLE })
  @ApiUnprocessableEntityResponse({
    description:
      "Avanço inválido (negativo, zero, não inteiro, campo desconhecido ou acima de 3650 dias no total).",
    type: ProblemDetailsDto,
    example: {
      type: "about:blank",
      title: "Dados inválidos",
      status: 422,
      detail: AVANCO_INVALIDO,
      errors: [{ campo: "dias", mensagem: "dias não pode ser negativo" }],
    },
  })
  @unauthorized
  async advanceClock(@CurrentSession() session: TestSession, @Body() body: unknown): Promise<ClockState> {
    const parsed = clockAdvanceSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new ProblemException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        AVANCO_INVALIDO,
        parsed.error.issues.map((i) => ({ campo: i.path.join(".") || "(corpo)", mensagem: i.message })),
      );
    }
    // Valida só o avanço em si (a partir de zero); o limite acumulado é checado no UPDATE atômico.
    let seconds: number;
    try {
      seconds = advance(
        { clockOffsetSeconds: 0 },
        {
          days: parsed.data.dias,
          hours: parsed.data.horas,
          minutes: parsed.data.minutos,
        },
      );
    } catch (e) {
      if (e instanceof InvalidClockAdvanceError) {
        throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, AVANCO_INVALIDO);
      }
      throw e;
    }
    const updated = await this.sessions.advanceClock(session.id, seconds, parsed.data.afeta_login === true);
    if (!updated) throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, AVANCO_INVALIDO);
    // `at` no relógio depois do avanço.
    await this.sessions.recordEvent(updated, "clock_advance", undefined, {
      segundos: seconds,
      afeta_login: parsed.data.afeta_login === true,
    });
    return clockState(updated);
  }

  @Post("clock/reset")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Volta o relógio da sessão ao normal",
    description:
      "Zera o deslocamento do relógio de teste do produto desta sessão: a hora volta a ser a hora real. " +
      "O relógio do login não volta (deslocamento_login_segundos continua igual).",
  })
  @ApiOkResponse({
    description: "Relógio de volta à hora real.",
    type: ClockStateDto,
    example: { agora: "2026-01-10T12:00:00.000Z", deslocamento_segundos: 0, deslocamento_login_segundos: 0 },
  })
  @unauthorized
  async resetClock(@CurrentSession() session: TestSession): Promise<ClockState> {
    const updated = await this.sessions.setClockOffset(session.id, 0);
    await this.sessions.recordEvent(updated, "clock_reset", undefined, {
      deslocamento_anterior_segundos: session.clockOffsetSeconds,
    });
    return clockState(updated);
  }

  @Post("reset")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Volta a caixa de areia da sessão ao estado inicial",
    description:
      "Restaura os dados de teste desta sessão (carrinho, biblioteca, aluguéis, assinatura...) ao estado inicial " +
      "documentado para o usuário. Não afeta outras sessões nem o relógio.",
  })
  @ApiOkResponse({
    description: "Caixa de areia restaurada.",
    type: SandboxResetDto,
    example: { resetado: true },
  })
  @unauthorized
  async resetSandbox(@CurrentSession() session: TestSession): Promise<{ resetado: true }> {
    await this.sandbox.reset(session);
    return { resetado: true };
  }
}
