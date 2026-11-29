import { Module } from "@nestjs/common";
import { SessionsModule } from "../sessions/sessions.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { TokensModule } from "./tokens.module";

/** Rotas de autenticação. Os tokens ficam no TokensModule (o guard da sessão também os usa). */
@Module({
  imports: [TokensModule, SessionsModule],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
