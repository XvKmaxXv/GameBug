-- CreateEnum
CREATE TYPE "item_type" AS ENUM ('compra', 'aluguel');

-- AlterTable
ALTER TABLE "cart_items" ADD COLUMN     "dias" INTEGER,
ADD COLUMN     "inicio" TEXT,
ADD COLUMN     "rental_id" UUID,
ADD COLUMN     "tipo" "item_type" NOT NULL DEFAULT 'compra';

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "dias" INTEGER,
ADD COLUMN     "inicio" TEXT,
ADD COLUMN     "rental_id" UUID,
ADD COLUMN     "tipo" "item_type" NOT NULL DEFAULT 'compra',
ADD COLUMN     "ultimo_dia" TEXT;

-- CreateTable
CREATE TABLE "rentals" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "inicio" TEXT NOT NULL,
    "comeca_em" TIMESTAMPTZ(3) NOT NULL,
    "vence_em" TIMESTAMPTZ(3) NOT NULL,
    "encerrado_em" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rentals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_orders" (
    "rental_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "dias" INTEGER NOT NULL,

    CONSTRAINT "rental_orders_pkey" PRIMARY KEY ("rental_id","order_id")
);

-- CreateIndex
CREATE INDEX "rentals_session_id_game_id_idx" ON "rentals"("session_id", "game_id");

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_rental_id_fkey" FOREIGN KEY ("rental_id") REFERENCES "rentals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

