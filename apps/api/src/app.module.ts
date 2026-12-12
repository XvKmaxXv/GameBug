import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { EnvModule, ENV } from "./config/env.module";
import type { Env } from "./config/env";
import { HealthController } from "./health/health.controller";
import { AccountsModule } from "./accounts/accounts.module";
import { AuthModule } from "./auth/auth.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CommerceModule } from "./commerce/commerce.module";
import { BugsModule } from "./bugs/bugs.module";
import { IncidentsModule } from "./incidents/incidents.module";
import { ProfileModule } from "./profile/profile.module";
import { PrismaModule } from "./prisma/prisma.module";
import { SandboxModule } from "./sandbox/sandbox.module";
import { SessionFlagsModule } from "./session-flags/session-flags.module";
import { SessionsModule } from "./sessions/sessions.module";
import { SubscriptionModule } from "./subscription/subscription.module";
import { TestToolsModule } from "./test-tools/test-tools.module";
import { WishlistModule } from "./wishlist/wishlist.module";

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
    BugsModule,
    SessionsModule,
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
    SessionFlagsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
