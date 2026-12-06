import { Module } from "@nestjs/common";
import { CommerceStateModule } from "../commerce/commerce-state.module";
import { SessionsModule } from "../sessions/sessions.module";
import { SubscriptionModule } from "../subscription/subscription.module";
import { HistoryService } from "./history.service";
import { ProfileStateModule } from "./profile-state.module";
import { ProfileController } from "./profile.controller";
import { ProfileService } from "./profile.service";

/** Perfil: dados, preferências (e, nas próximas tarefas, avatar, histórico e lista de desejos). */
@Module({
  imports: [SessionsModule, ProfileStateModule, CommerceStateModule, SubscriptionModule],
  controllers: [ProfileController],
  providers: [ProfileService, HistoryService],
  exports: [ProfileService],
})
export class ProfileModule {}
