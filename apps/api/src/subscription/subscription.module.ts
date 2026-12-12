import { Module } from "@nestjs/common";
import { realSleep, SLEEP } from "../common/sleep";
import { IncidentsModule } from "../incidents/incidents.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { PlansController } from "./plans.controller";
import { SubscriptionController } from "./subscription.controller";
import { SubscriptionService } from "./subscription.service";

/** Assinatura: planos, assinar e a renovação automática pelo relógio da sessão, na caixa de areia. */
@Module({
  imports: [SessionsModule, SandboxModule, IncidentsModule],
  controllers: [PlansController, SubscriptionController],
  providers: [SubscriptionService, { provide: SLEEP, useValue: realSleep }],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
