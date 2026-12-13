import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type LoginResponse,
  loginRequestSchema,
  loginResponseSchema,
  type MeResponse,
  meResponseSchema,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import type { Request, Response } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { AuthService, CONTA_PENDENTE, CREDENCIAL_INVALIDA, type IssuedTokens } from "./auth.service";
import { accessTokenFrom, clearAuthCookies, refreshTokenFrom, setAuthCookies } from "./cookies";
import { LimiteLogin } from "../rate-limit/login-limit.decorator";

class LoginRequestDto extends createZodDto(loginRequestSchema) {}
class LoginResponseDto extends createZodDto(loginResponseSchema) {}
class MeResponseDto extends createZodDto(meResponseSchema) {}

const TOKEN_EXAMPLE: LoginResponse = {
  access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzaWQiOiIuLi4iLCJzdWIiOiJxYV91c2VyIn0.assinatura",
  token_type: "Bearer",
  expira_em: "2026-01-10T12:15:00.000Z",
};

const problem = (status: number, title: string, detail: string) => ({
  type: "about:blank",
  title,
  status,
  detail,
});

@ApiTags("Autenticação")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post("login")
  @LimiteLogin()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Entrar",
    description:
      "Usuários de teste entram pelo nome de usuário (exato) e a senha comum; contas do cadastro entram pelo e-mail. " +
      "Cria uma sessão nova e devolve o token de acesso (15 min) no corpo e em dois cookies HttpOnly: " +
      "`gb_access` (token de acesso) e `gb_refresh` (token de renovação, só enviado para /api/auth). " +
      "Use o `access_token` no botão **Authorize** ou no cabeçalho `Authorization: Bearer`. " +
      "`seed` (opcional) só vale para o `chaos_user` e o `unstable_user`.",
  })
  @ApiBody({
    type: LoginRequestDto,
    examples: {
      qa: { summary: "Usuário de referência", value: { usuario: "qa_user", senha: "gamebug123" } },
      chaos: {
        summary: "chaos_user com seed",
        value: { usuario: "chaos_user", senha: "gamebug123", seed: "suite-01" },
      },
      conta: { summary: "Conta do cadastro", value: { usuario: "ana@exemplo.test", senha: "segredo123" } },
    },
  })
  @ApiOkResponse({ description: "Login feito.", type: LoginResponseDto, example: TOKEN_EXAMPLE })
  @ApiUnauthorizedResponse({
    description: "Usuário inexistente ou senha errada (mensagem sempre igual).",
    type: ProblemDetailsDto,
    example: problem(401, "Não autenticado", CREDENCIAL_INVALIDA),
  })
  @ApiForbiddenResponse({
    description: "Conta do cadastro ainda não confirmada.",
    type: ProblemDetailsDto,
    example: problem(403, "Acesso negado", CONTA_PENDENTE),
  })
  @ApiUnprocessableEntityResponse({
    description: "Campos ausentes ou inválidos (inclusive seed fora do formato).",
    type: ProblemDetailsDto,
    example: {
      ...problem(422, "Dados inválidos", "Os dados enviados são inválidos."),
      errors: [{ campo: "usuario", mensagem: "usuario é obrigatório" }],
    },
  })
  async login(
    @Body() body: LoginRequestDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    return this.respond(res, await this.auth.login(body.usuario, body.senha, body.seed));
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Renovar o token de acesso",
    description:
      "Usa o cookie `gb_refresh` para emitir um novo token de acesso e um novo token de renovação (rotação). " +
      "Um token recém-trocado ainda vale por 10 segundos (duas abas renovando ao mesmo tempo); reaproveitar um " +
      "token trocado há mais de 10 segundos encerra a sessão. A renovação não conta como atividade do usuário.",
  })
  @ApiOkResponse({ description: "Tokens renovados.", type: LoginResponseDto, example: TOKEN_EXAMPLE })
  @ApiUnauthorizedResponse({
    description: "Sem cookie, cookie inválido, sessão encerrada, inativa ou na duração máxima.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<LoginResponse> {
    return this.respond(res, await this.auth.refresh(refreshTokenFrom(req)));
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Sair",
    description:
      "Encerra a sessão no servidor (os tokens de acesso e de renovação dela deixam de valer) e apaga os cookies. " +
      "Aceita o cookie ou o `Authorization: Bearer`. Sem sessão, também responde 204.",
  })
  @ApiNoContentResponse({ description: "Sessão encerrada (ou já não havia sessão)." })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(accessTokenFrom(req), refreshTokenFrom(req));
    clearAuthCookies(res, this.env);
  }

  @Get("me")
  @UseGuards(CurrentSessionGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({
    summary: "Usuário e sessão atuais",
    description:
      "Dados do usuário logado e da sessão: início, fim da duração máxima (`expira_em`), hora do relógio de teste " +
      "do produto (`agora`) e a seed (só do chaos_user e do unstable_user).",
  })
  @ApiOkResponse({
    description: "Sessão atual.",
    type: MeResponseDto,
    example: {
      usuario: {
        login: "qa_user",
        nome: "qa_user",
        tipo: "pre_cadastrado",
        nome_exibicao: "qa_user",
        tem_avatar: false,
      },
      sessao: {
        id: "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b",
        inicio: "2026-01-10T12:00:00.000Z",
        expira_em: "2026-01-10T14:00:00.000Z",
        agora: "2026-01-10T12:05:00.000Z",
        seed: null,
      },
    } satisfies MeResponse,
  })
  @ApiUnauthorizedResponse({
    description: "Sem sessão válida.",
    type: ProblemDetailsDto,
    example: UNAUTHORIZED_EXAMPLE,
  })
  me(@CurrentSession() session: TestSession): Promise<MeResponse> {
    return this.auth.me(session);
  }

  private respond(res: Response, issued: IssuedTokens): LoginResponse {
    setAuthCookies(res, issued, this.env);
    return issued.body;
  }
}
