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
