import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";

const DIAS_RETIDOS = 7;
const UMA_HORA = 3600_000;
const DIA = 86400_000;

/**
 * Apaga contas pendentes, e-mails e sessões de teste paradas (`lastSeenAt`, hora real) há mais de 7 dias.
 * A sessão leva junto tudo o que pende dela (cascata); contas ativas ficam. Também apaga os tokens de
 * renovação usados há mais de 1 dia e os de sessões vencidas (duração máxima) há mais de 1 dia, em hora real.
 * Roda na subida e a cada hora. */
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

  async run(
    realNow: Date = new Date(),
  ): Promise<{ contas: number; emails: number; sessoes: number; tokens: number }> {
    const limite = new Date(realNow.getTime() - DIAS_RETIDOS * DIA);
    const contas = await this.prisma.account.deleteMany({
      where: { status: "pendente", createdAt: { lt: limite } },
    });
    const emails = await this.prisma.inboxMessage.deleteMany({ where: { createdAt: { lt: limite } } });
    const sessoes = await this.prisma.testSession.deleteMany({ where: { lastSeenAt: { lt: limite } } });
    // O `startedAt` é hora real e o relógio do login só anda para a frente: uma sessão iniciada há mais da
    // duração máxima, em hora real, já venceu. Mais 1 dia de folga, como para os usados.
    const umDia = new Date(realNow.getTime() - DIA);
    const vencidaAntes = new Date(umDia.getTime() - this.env.SESSION_MAX_HOURS * 3600_000);
    const tokens = await this.prisma.refreshToken.deleteMany({
      where: { OR: [{ usedAt: { lt: umDia } }, { session: { startedAt: { lt: vencidaAntes } } }] },
    });
    if (contas.count + emails.count + sessoes.count + tokens.count > 0) {
      this.logger.log(
        `Limpeza: ${contas.count} conta(s) pendente(s), ${emails.count} e-mail(s), ${sessoes.count} sessão(ões), ` +
          `${tokens.count} token(s) de renovação apagados.`,
      );
    }
    return { contas: contas.count, emails: emails.count, sessoes: sessoes.count, tokens: tokens.count };
  }
}
