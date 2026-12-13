import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";

const DIAS_RETIDOS = 7;
const UMA_HORA = 3600_000;

/**
 * Apaga contas pendentes, e-mails e sessões de teste paradas (`lastSeenAt`, hora real) há mais de 7 dias.
 * A sessão leva junto tudo o que pende dela (cascata); contas ativas ficam. Roda na subida e a cada hora. */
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

  async run(realNow: Date = new Date()): Promise<{ contas: number; emails: number; sessoes: number }> {
    const limite = new Date(realNow.getTime() - DIAS_RETIDOS * 86400_000);
    const contas = await this.prisma.account.deleteMany({
      where: { status: "pendente", createdAt: { lt: limite } },
    });
    const emails = await this.prisma.inboxMessage.deleteMany({ where: { createdAt: { lt: limite } } });
    const sessoes = await this.prisma.testSession.deleteMany({ where: { lastSeenAt: { lt: limite } } });
    if (contas.count + emails.count + sessoes.count > 0) {
      this.logger.log(
        `Limpeza: ${contas.count} conta(s) pendente(s), ${emails.count} e-mail(s), ${sessoes.count} sessão(ões) apagados.`,
      );
    }
    return { contas: contas.count, emails: emails.count, sessoes: sessoes.count };
  }
}
