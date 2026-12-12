import { Module } from "@nestjs/common";
import { REAL_NOW, realNow } from "../common/real-now";
import { SessionsModule } from "../sessions/sessions.module";
import { IncidentsController } from "./incidents.controller";
import { IncidentsService } from "./incidents.service";

@Module({
  imports: [SessionsModule],
  controllers: [IncidentsController],
  providers: [IncidentsService, { provide: REAL_NOW, useValue: realNow }],
  exports: [IncidentsService],
})
export class IncidentsModule {}
