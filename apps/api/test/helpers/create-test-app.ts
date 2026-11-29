import type { INestApplication, Type } from "@nestjs/common";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { AppModule } from "../../src/app.module";
import { ENV } from "../../src/config/env.module";
import { loadEnv } from "../../src/config/env";
import { configureApp } from "../../src/configure-app";
import { PrismaService } from "../../src/prisma/prisma.service";
import { testDatabaseUrl } from "./db";

export interface TestAppOptions {
  /** Variáveis de ambiente extras (strings, como viriam do processo). */
  env?: Record<string, string>;
  /** Substitui o PrismaService (ex.: para simular o banco fora do ar). */
  prisma?: unknown;
  /** Ajustes extras no módulo de teste (overrideGuard, overrideProvider...). */
  configure?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
  /** Módulos extras só de teste (ex.: rotas de exemplo). */
  extraImports?: Type[];
}

export function testEnv(extra: Record<string, string> = {}) {
  return loadEnv({
    APP_ENV: "test",
    DATABASE_URL: testDatabaseUrl(),
    SECRET_KEY: "chave-de-teste-com-pelo-menos-32-caracteres",
    ADMIN_PASSWORD: "admin-teste",
    ...extra,
  });
}

/** Sobe o app completo (com configureApp) contra o banco de teste. */
export async function createTestApp(options: TestAppOptions = {}): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule, ...(options.extraImports ?? [])] })
    .overrideProvider(ENV)
    .useValue(testEnv(options.env));
  if (options.prisma) builder = builder.overrideProvider(PrismaService).useValue(options.prisma);
  if (options.configure) builder = options.configure(builder);

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ bufferLogs: true });
  configureApp(app);
  await app.init();
  return app;
}
