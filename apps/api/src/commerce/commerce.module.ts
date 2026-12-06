import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { REAL_NOW, realNow } from "../common/real-now";
import { InboxModule } from "../inbox/inbox.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { SubscriptionModule } from "../subscription/subscription.module";
import { CartController } from "./cart.controller";
import { CartService } from "./cart.service";
import { CheckoutController } from "./checkout.controller";
import { CheckoutService } from "./checkout.service";
import { OrdersController } from "./orders.controller";
import { RentalsController } from "./rentals.controller";
import { RentalsService } from "./rentals.service";
import { OrdersService } from "./orders.service";
import { CommerceStateModule } from "./commerce-state.module";
import { LibraryController } from "./library.controller";

/** Compra: carrinho, cupons, checkout, pedidos e biblioteca, na caixa de areia da sessão. */
@Module({
  imports: [
    SessionsModule,
    SandboxModule,
    CatalogModule,
    CommerceStateModule,
    InboxModule,
    SubscriptionModule,
  ],
  controllers: [CartController, CheckoutController, OrdersController, LibraryController, RentalsController],
  providers: [
    CartService,
    CheckoutService,
    OrdersService,
    RentalsService,
    { provide: REAL_NOW, useValue: realNow },
  ],
  exports: [CommerceStateModule, CartService],
})
export class CommerceModule {}
