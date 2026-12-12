import { Module } from "@nestjs/common";
import { REAL_NOW, realNow } from "../common/real-now";
import { realSleep, SLEEP } from "../common/sleep";
import { SessionsModule } from "../sessions/sessions.module";
import { IncidentsController } from "./incidents.controller";
import { IncidentsService } from "./incidents.service";

@Module({
  imports: [SessionsModule],
  controllers: [IncidentsController],
  providers: [
    IncidentsService,
    { provide: REAL_NOW, useValue: realNow },
    { provide: SLEEP, useValue: realSleep },
  ],
  // REAL_NOW e SLEEP também servem ao IncidentMiddleware, aplicado no AppModule.
  exports: [IncidentsService, REAL_NOW, SLEEP],
})
export class IncidentsModule {}
