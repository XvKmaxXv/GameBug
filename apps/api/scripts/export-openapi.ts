/**
 * Gera (ou confere) o snapshot versionado apps/api/openapi.json.
 *   pnpm --filter api openapi:export   grava o arquivo
 *   pnpm --filter api openapi:check    sai com código 1 se o arquivo estiver desatualizado
 * Não conecta no banco: só monta o app para ler as rotas.
 */
import "reflect-metadata";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure-app";
import { renderOpenApi } from "../src/openapi/render";

// Valores só para montar o app (o ambiente é lido no create, não no import); nada aqui vai para produção.
process.env.DATABASE_URL ??= "postgresql://openapi:openapi@localhost:5432/openapi";
process.env.SECRET_KEY ??= "somente-para-gerar-o-openapi-0000000000";
process.env.ADMIN_PASSWORD ??= "somente-openapi";
process.env.APP_ENV ??= "test";

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  configureApp(app);
  const texto = renderOpenApi(app);
  const arquivo = join(__dirname, "..", "openapi.json");

  if (process.argv.includes("--check")) {
    let atual = "";
    try {
      atual = readFileSync(arquivo, "utf8");
    } catch {
      // arquivo ausente conta como desatualizado
    }
    if (atual !== texto) {
      console.error("openapi.json desatualizado: rode pnpm --filter api openapi:export");
      process.exitCode = 1;
    } else {
      console.log("openapi.json atualizado.");
    }
  } else {
    writeFileSync(arquivo, texto);
    console.log(`openapi.json gravado em ${arquivo}`);
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
