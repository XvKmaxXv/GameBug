import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type AccountStatusResponse,
  accountStatusResponseSchema,
  confirmRequestSchema,
  emailRequestSchema,
  registerRequestSchema,
} from "@gamebug/shared";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { publicOrigin } from "../common/public-origin";
import { AccountsService, EMAIL_JA_CADASTRADO } from "./accounts.service";
import { CODIGO_INVALIDO } from "./email-codes";

class RegisterRequestDto extends createZodDto(registerRequestSchema) {}
class ConfirmRequestDto extends createZodDto(confirmRequestSchema) {}
class EmailRequestDto extends createZodDto(emailRequestSchema) {}
class AccountStatusDto extends createZodDto(accountStatusResponseSchema) {}

const problem = (status: number, title: string, detail: string) => ({
  type: "about:blank",
  title,
  status,
  detail,
});

@ApiTags("Autenticação")
@Controller("auth")
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Criar conta",
    description:
      'Cria uma conta **pendente** e envia para a caixa de e-mail simulada o e-mail "Confirme seu cadastro no GameBug", ' +
      "com código de 6 dígitos e link, válidos por 24 horas no relógio da conta. O e-mail é guardado em minúsculas. " +
      "Senha: de 8 a 64 caracteres, com pelo menos uma letra e um número.",
  })
  @ApiBody({
    type: RegisterRequestDto,
    examples: {
      conta: {
        summary: "Conta nova",
        value: { nome: "Ana Teste", email: "qa+ana@exemplo.test", senha: "segredo123" },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Conta criada, aguardando confirmação.",
    type: AccountStatusDto,
    example: { email: "qa+ana@exemplo.test", status: "pendente" },
  })
  @ApiConflictResponse({
    description: "E-mail já cadastrado.",
    type: ProblemDetailsDto,
    example: problem(409, "Conflito", EMAIL_JA_CADASTRADO),
  })
  @ApiUnprocessableEntityResponse({ description: "Campos inválidos.", type: ProblemDetailsDto })
  register(@Body() body: RegisterRequestDto, @Req() req: Request): Promise<AccountStatusResponse> {
    return this.accounts.register(body, publicOrigin(req));
  }

  @Post("confirm")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Confirmar cadastro",
    description: "Ativa a conta com `{ email, codigo }` ou com o `{ token }` do link. Não faz login.",
  })
  @ApiBody({
    type: ConfirmRequestDto,
    examples: {
      codigo: { summary: "Por código", value: { email: "qa+ana@exemplo.test", codigo: "482913" } },
      link: { summary: "Pelo token do link", value: { token: "Zx8…" } },
    },
  })
  @ApiOkResponse({
    description: "Conta ativa.",
    type: AccountStatusDto,
    example: { email: "qa+ana@exemplo.test", status: "ativa" },
  })
  @ApiUnprocessableEntityResponse({
    description: "Código errado, expirado, já usado ou substituído (ou corpo inválido).",
    type: ProblemDetailsDto,
    example: problem(422, "Dados inválidos", CODIGO_INVALIDO),
  })
  confirm(@Body() body: ConfirmRequestDto): Promise<AccountStatusResponse> {
    return this.accounts.confirm(body);
  }

  @Post("confirm/resend")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Reenviar código de confirmação",
    description:
      'Para uma conta pendente, envia "Seu novo código de confirmação" e invalida o código anterior. ' +
      "Responde 202 sempre, exista a conta ou não.",
  })
  @ApiBody({ type: EmailRequestDto, examples: { reenvio: { value: { email: "qa+ana@exemplo.test" } } } })
  @ApiAcceptedResponse({ description: "Pedido recebido." })
  @ApiUnprocessableEntityResponse({ description: "E-mail inválido.", type: ProblemDetailsDto })
  async resend(@Body() body: EmailRequestDto, @Req() req: Request): Promise<void> {
    await this.accounts.resend(body.email, publicOrigin(req));
  }
}
