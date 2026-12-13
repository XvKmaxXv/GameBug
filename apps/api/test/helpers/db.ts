import { PrismaClient } from "@prisma/client";

/** Banco usado pelos testes internos. Localmente: `docker compose --profile test up -d db-test`. */
export function testDatabaseUrl(): string {
  // 127.0.0.1, e não localhost: no Windows, o motor do Prisma tenta ::1 antes e leva cerca de 2 s para abrir
  // cada conexão nova do pool, mais que o `maxWait` padrão (2 s) de uma transação interativa. Leituras
  // simultâneas (com a sincronização das notificações em segundo plano) davam 500 de vez em quando.
  return process.env.TEST_DATABASE_URL ?? "postgresql://gamebug:gamebug@127.0.0.1:5433/gamebug_test";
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
  // Uma sincronização das notificações em segundo plano (depois da última ação do teste anterior) pode estar
  // gravando ao mesmo tempo; o Postgres resolve o impasse derrubando um dos lados. Tenta de novo.
  for (let tentativa = 1; ; tentativa++) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
      return;
    } catch (e) {
      const impasse = e instanceof Error && e.message.includes("40P01");
      if (!impasse || tentativa >= 5) throw e;
    }
  }
}
