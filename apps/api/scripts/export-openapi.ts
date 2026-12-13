/**
 * Gera (ou confere) os snapshots versionados apps/api/openapi.json e apps/api/openapi-admin.json.
 *   pnpm --filter api openapi:export   grava os dois arquivos
 *   pnpm --filter api openapi:check    sai com código 1 se qualquer um estiver desatualizado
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

/** Os documentos versionados: o público e o do admin. */
const DOCUMENTOS = [
  { doc: "publico", nome: "openapi.json" },
  { doc: "admin", nome: "openapi-admin.json" },
] as const;

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  configureApp(app);
  const conferir = process.argv.includes("--check");

  for (const { doc, nome } of DOCUMENTOS) {
    const texto = renderOpenApi(app, doc);
    const arquivo = join(__dirname, "..", nome);
    if (conferir) {
      let atual = "";
      try {
        atual = readFileSync(arquivo, "utf8");
      } catch {
        // arquivo ausente conta como desatualizado
      }
      if (atual !== texto) {
        console.error(`${nome} desatualizado: rode pnpm --filter api openapi:export`);
        process.exitCode = 1;
      } else {
        console.log(`${nome} atualizado.`);
      }
    } else {
      writeFileSync(arquivo, texto);
      console.log(`${nome} gravado em ${arquivo}`);
    }
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
