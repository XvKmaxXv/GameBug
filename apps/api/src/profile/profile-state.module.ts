import { Module } from "@nestjs/common";
import { SandboxModule } from "../sandbox/sandbox.module";
import { ProfileState } from "./profile-state";

/** Estado do perfil, à parte do módulo das rotas: o catálogo e a autenticação o usam sem ciclo. */
@Module({
  imports: [SandboxModule],
  providers: [ProfileState],
  exports: [ProfileState],
})
export class ProfileStateModule {}
