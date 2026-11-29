import { PrismaClient } from "@prisma/client";

/** Banco usado pelos testes internos. Localmente: `docker compose --profile test up -d db-test`. */
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? "postgresql://gamebug:gamebug@localhost:5433/gamebug_test";
}

/** Apaga os dados de todas as tabelas (menos o histórico de migrações). */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
