import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { testDatabaseUrl } from "./helpers/db";

const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl() } } });
afterAll(async () => prisma.$disconnect());

async function columns(table: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ column_name: string }[]>`
    SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table}`;
  return rows.map((r) => r.column_name).sort();
}

describe("esquema da autenticação", () => {
  it("tabelas da autenticação existem", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    const nomes = rows.map((r) => r.table_name);
    for (const t of ["accounts", "refresh_tokens", "email_codes", "inbox_messages"])
      expect(nomes).toContain(t);
  });

  it("test_sessions ganha os campos do login", async () => {
    const cols = await columns("test_sessions");
    for (const c of [
      "account_id",
      "auth_clock_offset_seconds",
      "last_activity_at",
      "revoked_at",
      "revoke_reason",
      "refresh_attempts",
    ])
      expect(cols).toContain(c);
  });

  it("relógios não aceitam deslocamento negativo", async () => {
    await expect(
      prisma.$executeRaw`INSERT INTO test_sessions (id, username, active_bugs, nonce, last_seen_at, auth_clock_offset_seconds)
        VALUES (gen_random_uuid(), 'x', '{}', 'n', now(), -1)`,
    ).rejects.toThrow(/auth_clock_offset/);
    await expect(
      prisma.$executeRaw`INSERT INTO accounts (id, email, name, password_hash, status, active_bugs, clock_offset_seconds)
        VALUES (gen_random_uuid(), 'a@b.test', 'A', 'h', 'pendente', '{}', -1)`,
    ).rejects.toThrow(/clock_offset/);
  });
});

describe("esquema da compra", () => {
  it("tabelas da compra existem", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    const nomes = rows.map((r) => r.table_name);
    for (const t of ["cart_items", "orders", "order_items", "library_entries", "coupon_uses"])
      expect(nomes).toContain(t);
  });

  it("test_sessions ganha os campos da compra", async () => {
    const cols = await columns("test_sessions");
    for (const c of ["cart_coupon", "commerce_init_at", "order_seq", "card_orders_paid", "cart_hold_until"])
      expect(cols).toContain(c);
  });
});

describe("esquema da assinatura", () => {
  it("tabelas da assinatura existem", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    const nomes = rows.map((r) => r.table_name);
    for (const t of ["subscriptions", "subscription_charges"]) expect(nomes).toContain(t);
  });

  it("do cartão, só o final, a validade e o resultado das renovações", async () => {
    const cols = await columns("subscriptions");
    expect(cols.filter((c) => c.startsWith("cartao"))).toEqual([
      "cartao_final",
      "cartao_recusa_renovacao",
      "cartao_validade",
    ]);
  });
});

describe("esquema da área do usuário", () => {
  it("tabelas do perfil e da lista de desejos existem", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    const nomes = rows.map((r) => r.table_name);
    for (const t of ["session_profiles", "session_avatars", "wishlist_items", "wishlist_additions"])
      expect(nomes).toContain(t);
  });

  it("padrões das preferências e da bio", async () => {
    const rows = await prisma.$queryRaw<{ column_name: string; column_default: string | null }[]>`
      SELECT column_name, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'session_profiles'`;
    const padrao = Object.fromEntries(rows.map((r) => [r.column_name, r.column_default]));
    expect(padrao["ofertas_email"]).toBe("false");
    expect(padrao["avisos"]).toBe("true");
    expect(padrao["esconder_18"]).toBe("false");
    expect(padrao["perfil_publico"]).toBe("false");
    expect(padrao["bio"]).toContain("''");
  });

  it("a lista de desejos não tem índice único por (sessão, jogo)", async () => {
    const rows = await prisma.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes WHERE tablename = 'wishlist_items'`;
    expect(rows.some((r) => r.indexdef.includes("UNIQUE") && r.indexdef.includes("game_id"))).toBe(false);
  });
});

describe("esquema do admin: pacotes e usuários próprios", () => {
  it("custom_packs e custom_users têm as colunas do admin", async () => {
    expect(await columns("custom_packs")).toEqual(["bugs", "created_at", "name", "updated_at"]);
    expect(await columns("custom_users")).toEqual(["created_at", "pack", "username"]);
  });

  it("custom_users tem índice por pacote e nenhuma chave estrangeira (o pacote pode ser fixo)", async () => {
    const idx = await prisma.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes WHERE tablename = 'custom_users'`;
    expect(idx.some((r) => r.indexdef.includes("(pack)"))).toBe(true);
    const fks = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM information_schema.table_constraints
      WHERE table_name = 'custom_users' AND constraint_type = 'FOREIGN KEY'`;
    expect(Number(fks[0]!.n)).toBe(0);
  });
});
