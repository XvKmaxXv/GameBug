import { Module } from "@nestjs/common";
import { CommerceStateModule } from "../commerce/commerce-state.module";
import { InboxModule } from "../inbox/inbox.module";
import { IncidentsModule } from "../incidents/incidents.module";
import { ProfileStateModule } from "../profile/profile-state.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { SubscriptionModule } from "../subscription/subscription.module";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";

/** Notificações da sessão: avisos por data e de estado, e as rotas JSON. O canal em tempo real vem à parte. */
@Module({
  imports: [
    SessionsModule,
    SandboxModule,
    ProfileStateModule,
    CommerceStateModule,
    SubscriptionModule,
    IncidentsModule,
    InboxModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
