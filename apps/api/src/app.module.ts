import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { EnvModule, ENV } from "./config/env.module";
import type { Env } from "./config/env";
import { AccountsModule } from "./accounts/accounts.module";
import { AdminModule } from "./admin/admin.module";
import { AreaMiddleware } from "./areas/area.middleware";
import { AreasModule } from "./areas/areas.module";
import { AuthModule } from "./auth/auth.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CommerceModule } from "./commerce/commerce.module";
import { HealthModule } from "./health/health.module";
import { BugsModule } from "./bugs/bugs.module";
import { IncidentMiddleware } from "./incidents/incident.middleware";
import { IncidentsModule } from "./incidents/incidents.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { SyncAfterMutationInterceptor } from "./notifications/sync-after-mutation.interceptor";
import { ProfileModule } from "./profile/profile.module";
import { PrismaModule } from "./prisma/prisma.module";
import { SandboxModule } from "./sandbox/sandbox.module";
import { SessionFlagsModule } from "./session-flags/session-flags.module";
import { SessionsModule } from "./sessions/sessions.module";
import { SubscriptionModule } from "./subscription/subscription.module";
import { TestToolsModule } from "./test-tools/test-tools.module";
import { UsersModule } from "./users/users.module";
import { WishlistModule } from "./wishlist/wishlist.module";
import { RateLimitModule } from "./rate-limit/rate-limit.module";

function canResolve(id: string): boolean {
  try {
    require.resolve(id);
    return true;
  } catch {
    return false;
  }
}

@Module({
  imports: [
    EnvModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.APP_ENV === "test" ? "silent" : env.APP_ENV === "production" ? "info" : "debug",
          // Logs legíveis só em desenvolvimento, num terminal; nos containers ficam em JSON estruturado.
          ...(env.APP_ENV === "development" && process.stdout.isTTY && canResolve("pino-pretty")
            ? { transport: { target: "pino-pretty" } }
            : {}),
          // Nunca registra cabeçalhos com credenciais.
          redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
        },
      }),
    }),
    PrismaModule,
    HealthModule,
    BugsModule,
    SessionsModule,
    UsersModule,
    AuthModule,
    AccountsModule,
    CatalogModule,
    CommerceModule,
    SubscriptionModule,
    ProfileModule,
    WishlistModule,
    SandboxModule,
    TestToolsModule,
    IncidentsModule,
    NotificationsModule,
    SessionFlagsModule,
    AdminModule,
    AreasModule,
    RateLimitModule,
  ],
  // Depois de cada ação que altera dados, as notificações são calculadas e vão para o canal em tempo real.
  providers: [{ provide: APP_INTERCEPTOR, useClass: SyncAfterMutationInterceptor }],
})
export class AppModule implements NestModule {
  /**
   * Antes de todas as rotas: primeiro o registro das áreas exercitadas (grava na entrada, então conta mesmo
   * quando o incidente responde 503), depois os efeitos dos incidentes (cada middleware decide o que é isento).
   */
  configure(consumer: MiddlewareConsumer): void {
    // "{*splat}" é o "todas as rotas" do path-to-regexp 8 (Nest 11), sem o aviso de rota legada do "*".
    consumer.apply(AreaMiddleware, IncidentMiddleware).forRoutes("{*splat}");
  }
}
