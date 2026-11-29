import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { loadEnv } from "./config/env";
import { configureApp } from "./configure-app";

async function bootstrap(): Promise<void> {
  // Valida o ambiente antes de tudo: a API não sobe sem SECRET_KEY e ADMIN_PASSWORD válidos.
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(env.PORT, "0.0.0.0");
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
