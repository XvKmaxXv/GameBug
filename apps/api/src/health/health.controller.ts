import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import { SemLimite } from "../rate-limit/login-limit.decorator";

const healthOkSchema = z.object({ status: z.literal("ok"), database: z.literal("ok") });
const healthDegradedSchema = z.object({ status: z.literal("degraded"), database: z.literal("error") });

class HealthOkDto extends createZodDto(healthOkSchema) {}
class HealthDegradedDto extends createZodDto(healthDegradedSchema) {}

type Health = z.infer<typeof healthOkSchema> | z.infer<typeof healthDegradedSchema>;

@ApiTags("Sistema")
@SemLimite()
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: "Saúde da aplicação",
    description:
      "Informa se a API está no ar e se consegue falar com o banco de dados. Não exige autenticação.",
  })
  @ApiOkResponse({
    description: "API e banco funcionando.",
    type: HealthOkDto,
    example: { status: "ok", database: "ok" },
  })
  @ApiServiceUnavailableResponse({
    description: "A API está no ar, mas o banco de dados não responde.",
    type: HealthDegradedDto,
    example: { status: "degraded", database: "error" },
  })
  async check(@Res({ passthrough: true }) res: Response): Promise<Health> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok", database: "ok" };
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { status: "degraded", database: "error" };
    }
  }
}
