import { Module } from "@nestjs/common";
import { IncidentsModule } from "../incidents/incidents.module";
import { SessionsModule } from "../sessions/sessions.module";
import { UsersModule } from "../users/users.module";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminPacksController } from "./admin-packs.controller";
import { AdminUsersController } from "./admin-users.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminGuard } from "./admin.guard";

/**
 * Painel do dono do site (fora do treino, sem bugs). Fica fora do Swagger público, dos incidentes e de
 * qualquer guarda de sessão do produto. O REAL_NOW vem do IncidentsModule.
 */
@Module({
  imports: [IncidentsModule, SessionsModule, UsersModule],
  controllers: [AdminAuthController, AdminPacksController, AdminUsersController],
  providers: [AdminAuthService, AdminGuard],
  exports: [AdminAuthService, AdminGuard],
})
export class AdminModule {}
