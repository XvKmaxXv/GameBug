import { Module } from "@nestjs/common";
import { SessionsModule } from "../sessions/sessions.module";
import { CustomUsersService } from "./custom-users.service";

/** Usuários de teste próprios (criados no admin). O CustomPacksService vem do BugsModule (global). */
@Module({
  imports: [SessionsModule],
  providers: [CustomUsersService],
  exports: [CustomUsersService],
})
export class UsersModule {}
