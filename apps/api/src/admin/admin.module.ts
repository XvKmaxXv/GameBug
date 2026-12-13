import { Module } from "@nestjs/common";
import { IncidentsModule } from "../incidents/incidents.module";
import { SessionsModule } from "../sessions/sessions.module";
import { UsersModule } from "../users/users.module";
import { AdminBugsController } from "./admin-bugs.controller";
import { AdminBugsService } from "./admin-bugs.service";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminMetaController } from "./admin-meta.controller";
import { AdminPacksController } from "./admin-packs.controller";
import { AdminSessionsController } from "./admin-sessions.controller";
import { AdminSessionsService } from "./admin-sessions.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminGuard } from "./admin.guard";

/**
 * Painel do dono do site (fora do treino, sem bugs). Fica fora do Swagger público, dos incidentes e de
 * qualquer guarda de sessão do produto. O REAL_NOW vem do IncidentsModule.
 */
@Module({
  imports: [IncidentsModule, SessionsModule, UsersModule],
  controllers: [
    AdminAuthController,
    AdminPacksController,
    AdminUsersController,
    AdminSessionsController,
    AdminBugsController,
    AdminMetaController,
  ],
  providers: [AdminAuthService, AdminGuard, AdminSessionsService, AdminBugsService],
  exports: [AdminAuthService, AdminGuard],
})
export class AdminModule {}
