import type { CanActivate, ExecutionContext, INestApplication } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import { PrismaService } from "../../src/prisma/prisma.service";

/**
 * Substituto do CurrentSessionGuard nos testes: carrega do banco a sessão escolhida
 * (como o guard real fará com o token, na Etapa 1). Use `holder.use(session)`.
 */
export function fakeSessionGuard(getApp: () => INestApplication) {
  let sessionId: string | undefined;
  const guard: CanActivate = {
    async canActivate(ctx: ExecutionContext): Promise<boolean> {
      if (!sessionId) return false;
      const req = ctx.switchToHttp().getRequest<{ session?: TestSession }>();
      req.session = await getApp()
        .get(PrismaService)
        .testSession.findUniqueOrThrow({ where: { id: sessionId } });
      return true;
    },
  };
  return {
    guard,
    use(session: TestSession) {
      sessionId = session.id;
    },
  };
}
