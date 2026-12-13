import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from "@nestjs/common";
import {
  ApiBody,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  type AdminMe,
  adminLoginSchema,
  adminMeSchema,
  MSG_ADMIN_CREDENCIAL,
  MSG_ADMIN_LOGIN,
  MSG_ADMIN_TENTATIVAS,
} from "@gamebug/shared";
import type { Request, Response } from "express";
import { createZodDto } from "nestjs-zod";
import { ProblemDetailsDto } from "../common/problem-details.dto";
import { PROBLEM_TITLES } from "../common/problem-details.filter";
import { AdminAuthService, AdminTentativasException } from "./admin-auth.service";
import { clearAdminCookie, setAdminCookie } from "./admin-cookie";
import { AdminGuard } from "./admin.guard";

class AdminLoginDto extends createZodDto(adminLoginSchema) {}
class AdminMeDto extends createZodDto(adminMeSchema) {}

const ME_EXAMPLE: AdminMe = { usuario: "admin", expira_em: "2026-01-10T20:00:00.000Z" };

const problem = (status: number, detail: string) => ({
  type: "about:blank",
  title: PROBLEM_TITLES[status],
  status,
  detail,
});

const SEM_LOGIN = {
  description: "Sem o cookie `gb_admin` válido (ausente, vencido, revogado ou um token do produto).",
  type: ProblemDetailsDto,
  example: problem(401, MSG_ADMIN_LOGIN),
};

const me = (expiraEm: Date): AdminMe => ({ usuario: "admin", expira_em: expiraEm.toISOString() });

@ApiTags("Admin")
@Controller("admin")
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Entrar no admin",
    description:
      "Login do dono do site: usuário `admin` e a senha da `ADMIN_PASSWORD` do ambiente. Grava o cookie " +
      "`gb_admin` (HttpOnly, SameSite=Strict, só enviado para /api/admin), que vale por 8 horas em hora real, " +
      "sem renovação. Cinco tentativas erradas do mesmo IP em 1 minuto bloqueiam o login (inclusive com a " +
      "senha certa) até a mais antiga sair da janela.",
  })
  @ApiBody({
    type: AdminLoginDto,
    examples: { admin: { summary: "Login do admin", value: { usuario: "admin", senha: "a-senha-do-env" } } },
  })
  @ApiOkResponse({
    description: "Login feito; o cookie `gb_admin` vem no `Set-Cookie`.",
    type: AdminMeDto,
    example: ME_EXAMPLE,
  })
  @ApiUnauthorizedResponse({
    description: "Usuário ou senha errados (mensagem sempre igual).",
    type: ProblemDetailsDto,
    example: problem(401, MSG_ADMIN_CREDENCIAL),
  })
  @ApiUnprocessableEntityResponse({
    description: "Campos ausentes, inválidos ou a mais.",
    type: ProblemDetailsDto,
    example: {
      ...problem(422, "Os dados enviados são inválidos."),
      errors: [{ campo: "senha", mensagem: "senha é obrigatório" }],
    },
  })
  @ApiTooManyRequestsResponse({
    description:
      "Tentativas erradas demais deste IP. O `Retry-After` diz em quantos segundos tentar de novo.",
    type: ProblemDetailsDto,
    headers: {
      "Retry-After": { description: "Segundos até liberar.", schema: { type: "integer", example: 42 } },
    },
    example: problem(429, MSG_ADMIN_TENTATIVAS),
  })
  async login(
    @Body() body: AdminLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AdminMe> {
    try {
      const { token, expiraEm } = await this.auth.login(body.usuario, body.senha, req.ip ?? "");
      setAdminCookie(res, req, token);
      return me(expiraEm);
    } catch (e) {
      if (e instanceof AdminTentativasException) res.setHeader("Retry-After", String(e.retryAfter));
      throw e;
    }
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AdminGuard)
  @ApiCookieAuth("admin")
  @ApiOperation({
    summary: "Sair do admin",
    description: "Revoga o token do admin (ele deixa de valer na hora) e apaga o cookie `gb_admin`.",
  })
  @ApiNoContentResponse({ description: "Saiu; o `Set-Cookie` apaga o `gb_admin`." })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): void {
    const admin = req.admin!;
    this.auth.revoke(admin.jti, admin.expiraEm);
    clearAdminCookie(res, req);
  }

  @Get("me")
  @UseGuards(AdminGuard)
  @ApiCookieAuth("admin")
  @ApiOperation({
    summary: "Login atual do admin",
    description: "Confirma o login do admin e diz quando ele vence (hora real).",
  })
  @ApiOkResponse({ description: "Logado como admin.", type: AdminMeDto, example: ME_EXAMPLE })
  @ApiUnauthorizedResponse(SEM_LOGIN)
  me(@Req() req: Request): AdminMe {
    return me(req.admin!.expiraEm);
  }
}
