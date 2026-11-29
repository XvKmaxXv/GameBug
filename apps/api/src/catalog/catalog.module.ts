import { Module } from "@nestjs/common";
import { CatalogSeedService } from "./catalog-seed.service";

/** Catálogo de jogos fictícios: dados fixos, listagem, detalhe, home e avaliações. */
@Module({
  providers: [CatalogSeedService],
  exports: [CatalogSeedService],
})
export class CatalogModule {}
