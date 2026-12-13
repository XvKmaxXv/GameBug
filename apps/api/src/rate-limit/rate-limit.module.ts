import { Module } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { LIMITE_GERAL, LIMITE_LOGIN, LIMITE_LOGIN_METADATA } from "./login-limit.decorator";
import { RateLimitGuard } from "./rate-limit.guard";

/** Janela dos dois limites. */
const JANELA_MS = 60_000;

/**
 * Limites de requisições por IP, por minuto, contados em memória (uma instância só da API).
 * O limite 0 desliga aquele nome, e é o padrão: localmente nada é limitado.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ENV, Reflector],
      useFactory: (env: Env, reflector: Reflector) => ({
        // O 429 e o Retry-After saem da guarda; os cabeçalhos X-RateLimit-* não fazem parte do contrato.
        setHeaders: false,
        throttlers: [
          {
            name: LIMITE_GERAL,
            ttl: JANELA_MS,
            limit: env.RATE_LIMIT_PER_MINUTE,
            skipIf: () => env.RATE_LIMIT_PER_MINUTE === 0,
          },
          {
            name: LIMITE_LOGIN,
            ttl: JANELA_MS,
            limit: env.RATE_LIMIT_LOGIN_PER_MINUTE,
            // Só as rotas com @LimiteLogin() contam aqui.
            skipIf: (context) =>
              env.RATE_LIMIT_LOGIN_PER_MINUTE === 0 ||
              !reflector.getAllAndOverride<boolean>(LIMITE_LOGIN_METADATA, [
                context.getHandler(),
                context.getClass(),
              ]),
          },
        ],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
