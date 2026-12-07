import { Module } from "@nestjs/common";
import { CommerceStateModule } from "../commerce/commerce-state.module";
import { realSleep, SLEEP } from "../common/sleep";
import { ProfileStateModule } from "../profile/profile-state.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { SubscriptionModule } from "../subscription/subscription.module";
import { CatalogSeedService } from "./catalog-seed.service";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";
import { ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

/** Catálogo de jogos fictícios: dados fixos, listagem, detalhe, home e avaliações. */
@Module({
  imports: [SessionsModule, SandboxModule, CommerceStateModule, SubscriptionModule, ProfileStateModule],
  controllers: [CatalogController, ReviewsController],
  providers: [CatalogSeedService, CatalogService, ReviewsService, { provide: SLEEP, useValue: realSleep }],
  exports: [CatalogSeedService, CatalogService, SLEEP],
})
export class CatalogModule {}
