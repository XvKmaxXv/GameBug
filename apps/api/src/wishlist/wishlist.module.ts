import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CommerceStateModule } from "../commerce/commerce-state.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { WishlistController } from "./wishlist.controller";
import { WishlistService } from "./wishlist.service";

/** Lista de desejos: adicionar, remover e reordenar jogos (a compra paga tira da lista). */
@Module({
  imports: [SessionsModule, SandboxModule, CatalogModule, CommerceStateModule],
  controllers: [WishlistController],
  providers: [WishlistService],
  exports: [WishlistService],
})
export class WishlistModule {}
