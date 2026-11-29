import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { CurrentSessionGuard } from "./current-session.guard";
import { SessionsService } from "./sessions.service";
import { TouchSessionInterceptor } from "./touch-session.interceptor";

@Module({
  providers: [
    SessionsService,
    CurrentSessionGuard,
    { provide: APP_INTERCEPTOR, useClass: TouchSessionInterceptor },
  ],
  exports: [SessionsService, CurrentSessionGuard],
})
export class SessionsModule {}
