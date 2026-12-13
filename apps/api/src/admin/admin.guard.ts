import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import type { Request } from "express";
import { ProblemException } from "../common/problem-details.filter";
import { AdminAuthService } from "./admin-auth.service";
import { adminTokenFrom } from "./admin-cookie";

/** Exige o cookie do admin. Tokens e cookies do produto não contam. Usado por todas as rotas do admin, menos o login. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AdminAuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const token = adminTokenFrom(req);
    const claims = token ? await this.auth.verify(token) : null;
    if (!claims) throw new ProblemException(HttpStatus.UNAUTHORIZED, MSG_ADMIN_LOGIN);
    req.admin = claims;
    return true;
  }
}
