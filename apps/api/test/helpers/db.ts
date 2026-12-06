import { PrismaClient } from "@prisma/client";

/** Banco usado pelos testes internos. Localmente: `docker compose --profile test up -d db-test`. */
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? "postgresql://gamebug:gamebug@localhost:5433/gamebug_test";
}

/** Todos os pacotes vazios: para testes que trocam o catálogo de bugs por um catálogo de teste. */
export const EMPTY_PACKS = {
  auth: [],
  checkout: [],
  rental: [],
  subscription: [],
  profile: [],
  visual: [],
  slow: [],
  flaky: [],
};

/** Tabelas de dados fixos (catálogo), carregadas na subida da API: o truncate as preserva. */
export const FIXED_TABLES = [
  "genres",
  "platforms",
  "games",
  "game_genres",
  "game_platforms",
  "fixed_reviews",
];

/** Apaga os dados de todas as tabelas, menos o histórico de migrações e os dados fixos do catálogo. */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  const tables = (
    await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  ).filter((t) => !FIXED_TABLES.includes(t.tablename));
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
