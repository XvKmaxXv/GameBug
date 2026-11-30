import { Module } from "@nestjs/common";
import { SandboxModule } from "../sandbox/sandbox.module";
import { CommerceState } from "./initial-state";

/**
 * Estado inicial da compra, num módulo próprio: o catálogo usa (para o `na_biblioteca` do detalhe)
 * e o módulo da compra também, sem dependência circular entre os dois.
 */
@Module({
  imports: [SandboxModule],
  providers: [CommerceState],
  exports: [CommerceState],
})
export class CommerceStateModule {}
