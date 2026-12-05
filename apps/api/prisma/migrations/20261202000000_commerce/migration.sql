-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('pago', 'aguardando_pagamento', 'recusado', 'expirado');

-- CreateEnum
CREATE TYPE "payment_type" AS ENUM ('cartao', 'pix');

-- AlterTable
ALTER TABLE "test_sessions" ADD COLUMN     "card_orders_paid" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "cart_coupon" TEXT,
ADD COLUMN     "cart_hold_until" TIMESTAMPTZ(3),
ADD COLUMN     "commerce_init_at" TIMESTAMPTZ(3),
ADD COLUMN     "order_seq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "cart_items" (
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("session_id","game_id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "status" "order_status" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "subtotal_centavos" INTEGER NOT NULL,
    "cupom" TEXT,
    "desconto_centavos" INTEGER NOT NULL,
    "total_centavos" INTEGER NOT NULL,
    "pagamento_tipo" "payment_type" NOT NULL,
    "cartao_final" TEXT,
    "parcelas" INTEGER,
    "pix_codigo" TEXT,
    "pix_expira_em" TIMESTAMPTZ(3),
    "comprador_nome" TEXT NOT NULL,
    "comprador_email" TEXT NOT NULL,
    "idempotency_key" TEXT,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" SERIAL NOT NULL,
    "order_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "preco_pago_centavos" INTEGER NOT NULL,
    "preco_original_centavos" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_entries" (
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "comprado_em" TIMESTAMPTZ(3) NOT NULL,
    "order_id" UUID NOT NULL,

    CONSTRAINT "library_entries_pkey" PRIMARY KEY ("session_id","game_id")
);

-- CreateTable
CREATE TABLE "coupon_uses" (
    "session_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "order_id" UUID NOT NULL,

    CONSTRAINT "coupon_uses_pkey" PRIMARY KEY ("session_id","codigo")
);

-- CreateIndex
CREATE INDEX "orders_session_id_created_at_idx" ON "orders"("session_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_session_id_idempotency_key_key" ON "orders"("session_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_entries" ADD CONSTRAINT "library_entries_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_entries" ADD CONSTRAINT "library_entries_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_entries" ADD CONSTRAINT "library_entries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_uses" ADD CONSTRAINT "coupon_uses_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_uses" ADD CONSTRAINT "coupon_uses_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

