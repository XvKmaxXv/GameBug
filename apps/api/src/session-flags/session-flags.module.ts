import { Module } from "@nestjs/common";
import { SessionsModule } from "../sessions/sessions.module";
import { SessionFlagsController } from "./session-flags.controller";

@Module({
  imports: [SessionsModule],
  controllers: [SessionFlagsController],
})
export class SessionFlagsModule {}
