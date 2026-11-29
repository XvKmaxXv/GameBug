import { Module } from "@nestjs/common";
import { SandboxModule } from "../sandbox/sandbox.module";
import { SessionsModule } from "../sessions/sessions.module";
import { TestToolsController } from "./test-tools.controller";

@Module({
  imports: [SessionsModule, SandboxModule],
  controllers: [TestToolsController],
})
export class TestToolsModule {}
