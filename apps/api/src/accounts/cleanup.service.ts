import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";

const DIAS_RETIDOS = 7;
const UMA_HORA = 3600_000;

/** Apaga contas pendentes e e-mails com mais de 7 dias (hora real). Roda na subida e a cada hora. */
@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Limpeza");
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.APP_ENV === "test") return;
    const tick = () => void this.run().catch((e: unknown) => this.logger.error(String(e)));
    tick();
    this.timer = setInterval(tick, UMA_HORA);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async run(realNow: Date = new Date()): Promise<{ contas: number; emails: number }> {
    const limite = new Date(realNow.getTime() - DIAS_RETIDOS * 86400_000);
    const contas = await this.prisma.account.deleteMany({
      where: { status: "pendente", createdAt: { lt: limite } },
    });
    const emails = await this.prisma.inboxMessage.deleteMany({ where: { createdAt: { lt: limite } } });
    return { contas: contas.count, emails: emails.count };
  }
}
