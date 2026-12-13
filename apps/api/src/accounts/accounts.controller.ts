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
  type ForgotResponse,
  forgotResponseSchema,
  registerRequestSchema,
  resetRequestSchema,
} from "@gamebug/shared";
import type { Request } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { publicOrigin } from "../common/public-origin";
import { AccountsService, EMAIL_JA_CADASTRADO } from "./accounts.service";
import { CODIGO_INVALIDO } from "./email-codes";
import { LimiteLogin } from "../rate-limit/login-limit.decorator";

class RegisterRequestDto extends createZodDto(registerRequestSchema) {}
class ConfirmRequestDto extends createZodDto(confirmRequestSchema) {}
class EmailRequestDto extends createZodDto(emailRequestSchema) {}
class AccountStatusDto extends createZodDto(accountStatusResponseSchema) {}
class ResetRequestDto extends createZodDto(resetRequestSchema) {}
class ForgotResponseDto extends createZodDto(forgotResponseSchema) {}

export const MENSAGEM_FORGOT = "Se o e-mail estiver cadastrado, enviaremos as instruções.";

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
  @LimiteLogin()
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
  @LimiteLogin()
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
  @LimiteLogin()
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

  @Post("password/forgot")
  @LimiteLogin()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Pedir recuperação de senha",
    description:
      "Responde sempre 202 com a mesma mensagem, exista a conta ou não. Se a conta existir e estiver ativa, envia " +
      '"Redefinição de senha" com código de 6 dígitos e link, válidos por 15 minutos no relógio da conta. ' +
      "Um pedido novo invalida o anterior. Usuários de teste não têm recuperação de senha.",
  })
  @ApiBody({ type: EmailRequestDto, examples: { pedido: { value: { email: "qa+ana@exemplo.test" } } } })
  @ApiAcceptedResponse({
    description: "Pedido recebido.",
    type: ForgotResponseDto,
    example: { mensagem: MENSAGEM_FORGOT },
  })
  @ApiUnprocessableEntityResponse({ description: "E-mail inválido.", type: ProblemDetailsDto })
  async forgot(@Body() body: EmailRequestDto, @Req() req: Request): Promise<ForgotResponse> {
    await this.accounts.forgot(body.email, publicOrigin(req));
    return { mensagem: MENSAGEM_FORGOT };
  }

  @Post("password/reset")
  @LimiteLogin()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Definir nova senha",
    description:
      "Troca a senha com `{ email, codigo, nova_senha }` ou `{ token, nova_senha }`. Encerra todas as sessões " +
      'abertas da conta e envia "Sua senha foi alterada". A nova senha segue a regra do cadastro.',
  })
  @ApiBody({
    type: ResetRequestDto,
    examples: {
      codigo: {
        summary: "Por código",
        value: { email: "qa+ana@exemplo.test", codigo: "482913", nova_senha: "novaSenha9" },
      },
      link: { summary: "Pelo token do link", value: { token: "Zx8…", nova_senha: "novaSenha9" } },
    },
  })
  @ApiOkResponse({ description: "Senha trocada.", example: { email: "qa+ana@exemplo.test" } })
  @ApiUnprocessableEntityResponse({
    description: "Código inválido, expirado ou já usado, ou nova senha fora da regra.",
    type: ProblemDetailsDto,
    example: problem(422, "Dados inválidos", CODIGO_INVALIDO),
  })
  reset(@Body() body: ResetRequestDto): Promise<{ email: string }> {
    return this.accounts.resetPassword(body);
  }
}
