import { Prisma, type PrismaClient } from "@prisma/client";
import type { AdminSchema } from "@gamebug/shared";

/** Host, porta e banco da `DATABASE_URL`, e o comando do psql no contêiner. Nunca a senha. */
export function connectionInfo(databaseUrl: string): AdminSchema["conexao"] {
  const url = new URL(databaseUrl);
  const usuario = decodeURIComponent(url.username);
  const banco = decodeURIComponent(url.pathname.replace(/^\//, ""));
  return {
    host: url.hostname,
    porta: url.port ? Number(url.port) : 5432,
    banco,
    comando: `docker compose exec db psql -U ${usuario} -d ${banco}`,
  };
}

type ColumnRow = { tabela: string; nome: string; tipo: string; nulo: boolean; padrao: string | null };

/**
 * Tabelas do schema `public` (menos `_prisma_migrations`), por nome (collation "C": byte a byte, igual em
 * qualquer banco, como o `sort()` do JavaScript), com as colunas na ordem da tabela.
 * Tipo, nulo e padrão vêm do `pg_catalog`; as descrições, dos comentários `///` do schema.prisma.
 */
export async function schemaTables(prisma: PrismaClient): Promise<AdminSchema["tabelas"]> {
  const linhas = await prisma.$queryRaw<ColumnRow[]>`
    SELECT c.relname AS tabela,
           a.attname AS nome,
           format_type(a.atttypid, a.atttypmod) AS tipo,
           NOT a.attnotnull AS nulo,
           pg_get_expr(d.adbin, d.adrelid) AS padrao
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
     WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
     ORDER BY c.relname COLLATE "C", a.attnum`;

  const docs = new Map(
    Prisma.dmmf.datamodel.models.map((m) => [
      m.dbName ?? m.name,
      {
        descricao: m.documentation ?? null,
        campos: new Map(m.fields.map((f) => [f.dbName ?? f.name, f.documentation ?? null])),
      },
    ]),
  );

  const tabelas = new Map<string, AdminSchema["tabelas"][number]>();
  for (const l of linhas) {
    const doc = docs.get(l.tabela);
    let t = tabelas.get(l.tabela);
    if (!t) {
      t = { nome: l.tabela, descricao: doc?.descricao ?? null, colunas: [] };
      tabelas.set(l.tabela, t);
    }
    t.colunas.push({
      nome: l.nome,
      tipo: l.tipo,
      nulo: l.nulo,
      padrao: l.padrao,
      descricao: doc?.campos.get(l.nome) ?? null,
    });
  }
  return [...tabelas.values()];
}
