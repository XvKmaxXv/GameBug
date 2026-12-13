import { Module } from "@nestjs/common";
import { IncidentsModule } from "../incidents/incidents.module";
import { SessionsModule } from "../sessions/sessions.module";
import { AreasService } from "./areas.service";

/** Áreas exercitadas por sessão. O AreaMiddleware é aplicado no AppModule, antes do IncidentMiddleware. */
@Module({
  imports: [SessionsModule, IncidentsModule],
  providers: [AreasService],
  // SessionIdentifier e IncidentsService chegam ao AreaMiddleware pelos módulos importados pelo AppModule.
  exports: [AreasService],
})
export class AreasModule {}
