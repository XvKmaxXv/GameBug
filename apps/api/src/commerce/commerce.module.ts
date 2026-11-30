import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { CartController } from "./cart.controller";
import { CartService } from "./cart.service";
import { CommerceStateModule } from "./commerce-state.module";
import { LibraryController } from "./library.controller";

/** Compra: carrinho, cupons, checkout, pedidos e biblioteca, na caixa de areia da sessão. */
@Module({
  imports: [SessionsModule, SandboxModule, CatalogModule, CommerceStateModule],
  controllers: [CartController, LibraryController],
  providers: [CartService],
  exports: [CommerceStateModule, CartService],
})
export class CommerceModule {}
