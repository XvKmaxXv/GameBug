import { Module } from "@nestjs/common";
import { TokensModule } from "../auth/tokens.module";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { REAL_NOW, realNow } from "../common/real-now";
import { CurrentSessionGuard } from "./current-session.guard";
import { OptionalSessionGuard } from "./optional-session.guard";
import { SessionAuthService } from "./session-auth.service";
import { SessionIdentifier } from "./session-identifier";
import { SessionsService } from "./sessions.service";
import { TouchSessionInterceptor } from "./touch-session.interceptor";

@Module({
  imports: [TokensModule],
  providers: [
    SessionsService,
    SessionAuthService,
    SessionIdentifier,
    CurrentSessionGuard,
    OptionalSessionGuard,
    { provide: APP_INTERCEPTOR, useClass: TouchSessionInterceptor },
    { provide: REAL_NOW, useValue: realNow },
  ],
  exports: [
    SessionsService,
    SessionAuthService,
    SessionIdentifier,
    CurrentSessionGuard,
    OptionalSessionGuard,
  ],
})
export class SessionsModule {}
