-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "estado_inicial" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "rentals" ADD COLUMN     "estado_inicial" BOOLEAN NOT NULL DEFAULT false;

