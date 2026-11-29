import { Module } from "@nestjs/common";
import { SessionsModule } from "../sessions/sessions.module";
import { SandboxRegistry } from "./sandbox.registry";

@Module({
  imports: [SessionsModule],
  providers: [SandboxRegistry],
  exports: [SandboxRegistry],
})
export class SandboxModule {}
