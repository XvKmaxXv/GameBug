import { Module } from "@nestjs/common";
import { realSleep, SLEEP } from "../common/sleep";
import { SessionsModule } from "../sessions/sessions.module";
import { CatalogSeedService } from "./catalog-seed.service";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";

/** Catálogo de jogos fictícios: dados fixos, listagem, detalhe, home e avaliações. */
@Module({
  imports: [SessionsModule],
  controllers: [CatalogController],
  providers: [CatalogSeedService, CatalogService, { provide: SLEEP, useValue: realSleep }],
  exports: [CatalogSeedService, CatalogService, SLEEP],
})
export class CatalogModule {}
