import { Module } from "@nestjs/common";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { CommerceState } from "./initial-state";
import { LibraryController } from "./library.controller";

/** Compra: carrinho, cupons, checkout, pedidos e biblioteca, na caixa de areia da sessão. */
@Module({
  imports: [SessionsModule, SandboxModule],
  controllers: [LibraryController],
  providers: [CommerceState],
  exports: [CommerceState],
})
export class CommerceModule {}
