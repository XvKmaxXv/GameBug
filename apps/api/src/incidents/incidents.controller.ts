import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import {
  INCIDENT_ORIGINS,
  INCIDENT_STATUSES,
  INCIDENT_TYPES,
  type Incident,
  type IncidentState,
  INCIDENT_ATRASO_MAX,
  INCIDENT_ATRASO_MIN,
  INCIDENT_ATRASO_PADRAO,
  INCIDENT_AVISO_MAX,
  INCIDENT_AVISO_MIN,
  INCIDENT_AVISO_PADRAO,
  INCIDENT_SEGUNDOS_MAX,
  INCIDENT_SEGUNDOS_MIN,
  INCIDENT_SEGUNDOS_PADRAO,
  incidentCreateSchema,
  MSG_INCIDENTE_EM_ANDAMENTO,
} from "@gamebug/shared";
import type { TestSession } from "@prisma/client";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { ProblemDetailsDto, UNAUTHORIZED_EXAMPLE } from "../common/problem-details.dto";
import { ProblemException } from "../common/problem-details.filter";
import { CurrentSession } from "../sessions/current-session.decorator";
import { CurrentSessionGuard } from "../sessions/current-session.guard";
import { IncidentsService } from "./incidents.service";

const INCIDENTE_INVALIDO = "Incidente inválido: confira os campos informados.";

const incidentDtoSchema = z.object({
  id: z.string().uuid(),
  tipo: z.enum(INCIDENT_TYPES),
  origem: z.enum(INCIDENT_ORIGINS),
  aviso_em: z.string().datetime().nullable(),
  inicio: z.string().datetime(),
  fim: z.string().datetime(),
  atraso_ms: z.number().int().nullable(),
  status: z.enum(INCIDENT_STATUSES),
});

/** Documenta o corpo de `incidentCreateSchema` (a validação real); as faixas vêm das constantes do shared. */
class IncidentCreateDto extends createZodDto(
  z
    .object({
      tipo: z.enum(INCIDENT_TYPES).describe("Tipo do incidente."),
      segundos: z
        .number()
        .int()
        .min(INCIDENT_SEGUNDOS_MIN)
        .max(INCIDENT_SEGUNDOS_MAX)
        .default(INCIDENT_SEGUNDOS_PADRAO)
        .describe("Duração do incidente, em segundos."),
      aviso_segundos: z
        .number()
        .int()
        .min(INCIDENT_AVISO_MIN)
        .max(INCIDENT_AVISO_MAX)
        .optional()
        .describe(
          `Só para manutencao: antecedência do aviso, em segundos (padrão ${INCIDENT_AVISO_PADRAO}).`,
        ),
      atraso_ms: z
        .number()
        .int()
        .min(INCIDENT_ATRASO_MIN)
        .max(INCIDENT_ATRASO_MAX)
        .optional()
        .describe(`Só para lentidao: atraso por resposta, em ms (padrão ${INCIDENT_ATRASO_PADRAO}).`),
    })
    .strict(),
) {}
class IncidentDto extends createZodDto(incidentDtoSchema) {}
class IncidentStateDto extends createZodDto(
  z.object({ atual: incidentDtoSchema.nullable(), proximos: z.array(incidentDtoSchema) }),
) {}

const INCIDENT_EXAMPLE: Incident = {
  id: "0b6f2a9e-3c4d-4e5f-8a1b-2c3d4e5f6a7b",
  tipo: "fora_do_ar",
  origem: "comando",
  aviso_em: null,
  inicio: "2026-01-10T12:00:00.000Z",
  fim: "2026-01-10T12:00:05.000Z",
  atraso_ms: null,
  status: "em_andamento",
};

const STATE_EXAMPLE: IncidentState = {
  atual: INCIDENT_EXAMPLE,
  proximos: [
    {
      id: "7c1d9e0f-1a2b-4c3d-9e4f-5a6b7c8d9e0f",
      tipo: "manutencao",
      origem: "surpresa",
      aviso_em: "2026-01-10T12:03:00.000Z",
      inicio: "2026-01-10T12:03:15.000Z",
      fim: "2026-01-10T12:03:35.000Z",
      atraso_ms: null,
      status: "agendado",
    },
  ],
};

const unauthorized = ApiUnauthorizedResponse({
  description: "Sem sessão válida.",
  type: ProblemDetailsDto,
  example: UNAUTHORIZED_EXAMPLE,
});

@ApiTags("Ferramentas de teste")
@ApiBearerAuth("bearer")
@UseGuards(CurrentSessionGuard)
@Controller("test")
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Post("incident")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Dispara um incidente agora",
    description:
      "Começa já um incidente na sessão: `fora_do_ar`, `pagamento_fora`, `manutencao`, `lentidao` ou `queda_conexao`. " +
      "`segundos` (1 a 600, padrão 30) é a duração. `aviso_segundos` (0 a 300, padrão 30) só vale para manutenção: " +
      "o aviso sai agora e o incidente começa depois dele. `atraso_ms` (500 a 10000, padrão 3000) só vale para lentidão. " +
      "Campos fora desta lista dão 422. Só um incidente por vez: se já houver um em andamento, responde 409.",
  })
  @ApiBody({
    type: IncidentCreateDto,
    examples: {
      foraDoAr: { summary: "Fora do ar por 5 segundos", value: { tipo: "fora_do_ar", segundos: 5 } },
      manutencao: {
        summary: "Manutenção com aviso de 10 segundos",
        value: { tipo: "manutencao", segundos: 30, aviso_segundos: 10 },
      },
      lentidao: { summary: "Lentidão de 4 s por resposta", value: { tipo: "lentidao", atraso_ms: 4000 } },
    },
  })
  @ApiCreatedResponse({ description: "Incidente iniciado.", type: IncidentDto, example: INCIDENT_EXAMPLE })
  @ApiConflictResponse({
    description: "Já existe um incidente em andamento.",
    type: ProblemDetailsDto,
    example: { type: "about:blank", title: "Conflito", status: 409, detail: MSG_INCIDENTE_EM_ANDAMENTO },
  })
  @ApiUnprocessableEntityResponse({
    description: "Corpo inválido (tipo desconhecido, valor fora da faixa ou campo que não vale para o tipo).",
    type: ProblemDetailsDto,
    example: {
      type: "about:blank",
      title: "Dados inválidos",
      status: 422,
      detail: INCIDENTE_INVALIDO,
      errors: [{ campo: "aviso_segundos", mensagem: "aviso_segundos só vale para manutenção" }],
    },
  })
  @unauthorized
  async create(@CurrentSession() session: TestSession, @Body() body: unknown): Promise<Incident> {
    const parsed = incidentCreateSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new ProblemException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        INCIDENTE_INVALIDO,
        parsed.error.issues.map((i) => ({ campo: i.path.join(".") || "(corpo)", mensagem: i.message })),
      );
    }
    return this.incidents.create(session.id, parsed.data);
  }

  @Get("incident")
  @ApiOperation({
    summary: "Incidente atual e próximos",
    description:
      "Devolve o incidente atual (em aviso ou em andamento, ou `null`) e os próximos agendados, " +
      "as surpresas sorteadas no login do `unstable_user` e do `chaos_user`. Horários em hora real.",
  })
  @ApiOkResponse({ description: "Estado dos incidentes.", type: IncidentStateDto, example: STATE_EXAMPLE })
  @unauthorized
  state(@CurrentSession() session: TestSession): Promise<IncidentState> {
    return this.incidents.state(session.id);
  }

  @Delete("incident")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Encerra o incidente atual",
    description: "Encerra já o incidente atual. Sem incidente atual, também responde 204.",
  })
  @ApiNoContentResponse({ description: "Incidente encerrado (ou nenhum em andamento)." })
  @unauthorized
  async end(@CurrentSession() session: TestSession): Promise<void> {
    await this.incidents.end(session.id);
  }

  @Delete("incident/surpresas")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Cancela as surpresas agendadas",
    description:
      "Apaga as surpresas que ainda não começaram. Não afeta o incidente atual nem os disparados por comando.",
  })
  @ApiNoContentResponse({ description: "Surpresas canceladas." })
  @unauthorized
  async cancelSurprises(@CurrentSession() session: TestSession): Promise<void> {
    await this.incidents.cancelSurprises(session.id);
  }
}
