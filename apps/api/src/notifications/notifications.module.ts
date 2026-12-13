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
import { DEFAULT_REALTIME_TIMINGS, REALTIME_TIMINGS, RealtimeHub } from "./realtime-hub";

/** Notificações da sessão: avisos por data e de estado, as rotas JSON e o canal em tempo real. */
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
  providers: [
    NotificationsService,
    RealtimeHub,
    { provide: REALTIME_TIMINGS, useValue: DEFAULT_REALTIME_TIMINGS },
  ],
  exports: [NotificationsService, RealtimeHub],
})
export class NotificationsModule {}
