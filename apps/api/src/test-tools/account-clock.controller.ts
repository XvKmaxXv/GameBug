import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from "@nestjs/common";
import {
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  accountClockAdvanceSchema,
  accountClockQuerySchema,
  accountClockResetSchema,
  type AccountClockState,
  accountClockStateSchema,
} from "@gamebug/shared";
import type { Account } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { AccountsService } from "../accounts/accounts.service";
import { accountNow } from "../accounts/email-codes";
import { advance, InvalidClockAdvanceError, MAX_OFFSET_SECONDS } from "../clock/clock";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";

const AVANCO_INVALIDO = "Avanço inválido: informe um valor positivo de até 3650 dias no total.";
const CONTA_NAO_ENCONTRADA = "Conta não encontrada.";

class AccountClockStateDto extends createZodDto(accountClockStateSchema) {}
class AccountClockAdvanceDto extends createZodDto(accountClockAdvanceSchema) {}
class AccountClockResetDto extends createZodDto(accountClockResetSchema) {}

const EXEMPLO: AccountClockState = {
  email: "qa+ana@exemplo.test",
  agora: "2026-01-10T12:16:00.000Z",
  deslocamento_segundos: 960,
};
const notFound = ApiNotFoundResponse({
  description: "Nenhuma conta com esse e-mail.",
  type: ProblemDetailsDto,
  example: { type: "about:blank", title: "Não encontrado", status: 404, detail: CONTA_NAO_ENCONTRADA },
});

function invalido(issues?: { path: (string | number)[]; message: string }[]): ProblemException {
  return new ProblemException(
    HttpStatus.UNPROCESSABLE_ENTITY,
    AVANCO_INVALIDO,
    issues?.map((i) => ({ campo: i.path.join(".") || "(corpo)", mensagem: i.message })),
  );
}

/**
 * Relógio de cada conta do cadastro: conta os prazos dos códigos enviados por e-mail (confirmação e
 * recuperação de senha), que acontecem sem login. Não exige login, como a caixa de e-mail.
 */
@ApiTags("Ferramentas de teste")
@Controller("test/account-clock")
export class AccountClockController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Hora atual do relógio de uma conta",
    description: "Hora do relógio da conta, que conta os prazos dos códigos de e-mail. Não exige login.",
  })
  @ApiQuery({ name: "email", example: EXEMPLO.email })
  @ApiOkResponse({ description: "Hora da conta.", type: AccountClockStateDto, example: EXEMPLO })
  @notFound
  @ApiUnprocessableEntityResponse({ description: "`email` ausente.", type: ProblemDetailsDto })
  async get(@Query() query: unknown): Promise<AccountClockState> {
    const parsed = accountClockQuerySchema.safeParse(query);
    if (!parsed.success) throw invalido(parsed.error.issues);
    return state(await this.find(parsed.data.email));
  }

  @Post("advance")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Avança o relógio de uma conta",
    description:
      "Avança o relógio da conta em dias, horas e minutos (inteiros, não negativos, total maior que zero), " +
      "até 3650 dias no total. Serve para testar a expiração dos códigos de confirmação (24 h) e de recuperação (15 min).",
  })
  @ApiBody({
    type: AccountClockAdvanceDto,
    examples: { recuperacao: { summary: "16 minutos", value: { email: EXEMPLO.email, minutos: 16 } } },
  })
  @ApiOkResponse({ description: "Relógio avançado.", type: AccountClockStateDto, example: EXEMPLO })
  @notFound
  @ApiUnprocessableEntityResponse({
    description:
      "Avanço inválido (negativo, zero, não inteiro, campo desconhecido, sem e-mail ou acima de 3650 dias).",
    type: ProblemDetailsDto,
  })
  async advance(@Body() body: unknown): Promise<AccountClockState> {
    const parsed = accountClockAdvanceSchema.safeParse(body ?? {});
    if (!parsed.success) throw invalido(parsed.error.issues);
    let seconds: number;
    try {
      seconds = advance(
        { clockOffsetSeconds: 0 },
        { days: parsed.data.dias, hours: parsed.data.horas, minutes: parsed.data.minutos },
      );
    } catch (e) {
      if (e instanceof InvalidClockAdvanceError) throw invalido();
      throw e;
    }
    const account = await this.find(parsed.data.email);
    const { count } = await this.prisma.account.updateMany({
      where: { id: account.id, clockOffsetSeconds: { lte: MAX_OFFSET_SECONDS - seconds } },
      data: { clockOffsetSeconds: { increment: seconds } },
    });
    if (count === 0) throw invalido();
    return state(await this.prisma.account.findUniqueOrThrow({ where: { id: account.id } }));
  }

  @Post("reset")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Volta o relógio de uma conta à hora real",
    description:
      "Zera o deslocamento do relógio da conta: os prazos dos e-mails voltam a seguir a hora real.",
  })
  @ApiBody({ type: AccountClockResetDto, examples: { reset: { value: { email: EXEMPLO.email } } } })
  @ApiOkResponse({
    description: "Relógio de volta à hora real.",
    type: AccountClockStateDto,
    example: { ...EXEMPLO, deslocamento_segundos: 0 },
  })
  @notFound
  async reset(@Body() body: unknown): Promise<AccountClockState> {
    const parsed = accountClockResetSchema.safeParse(body ?? {});
    if (!parsed.success) throw invalido(parsed.error.issues);
    const account = await this.find(parsed.data.email);
    return state(
      await this.prisma.account.update({ where: { id: account.id }, data: { clockOffsetSeconds: 0 } }),
    );
  }

  private async find(email: string): Promise<Account> {
    const account = await this.accounts.findByEmail(email);
    if (!account) throw new ProblemException(HttpStatus.NOT_FOUND, CONTA_NAO_ENCONTRADA);
    return account;
  }
}

function state(account: Account): AccountClockState {
  return {
    email: account.email,
    agora: accountNow(account).toISOString(),
    deslocamento_segundos: account.clockOffsetSeconds,
  };
}
