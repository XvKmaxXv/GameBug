import { execSync } from "node:child_process";
import { testDatabaseUrl } from "./helpers/db";

/**
 * globalSetup do Vitest: aplica as migrações pendentes no banco de teste,
 * uma vez por execução (`migrate deploy`, que não apaga dados).
 * Entre os testes, cada arquivo que usa o banco chama `truncateAll`.
 * Se uma migração já aplicada mudar, recrie o banco de teste:
 *   docker compose --profile test down -v && docker compose --profile test up -d db-test
 */
export default function setup(): void {
  // O Vitest roda a partir de apps/api (onde está o vitest.config.ts).
  const cwd = process.cwd();
  try {
    execSync("node node_modules/prisma/build/index.js migrate deploy", {
      cwd,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
      stdio: "pipe",
    });
  } catch (e) {
    const out = (e as { stderr?: Buffer; stdout?: Buffer }).stderr?.toString() ?? "";
    throw new Error(
      `Não foi possível preparar o banco de teste (${testDatabaseUrl()}).\n` +
        "Suba-o com: docker compose --profile test up -d db-test\n" +
        "Se uma migração já aplicada mudou, recrie-o: docker compose --profile test down -v\n" +
        out,
    );
  }
}
