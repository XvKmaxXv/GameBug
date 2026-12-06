-- CreateEnum
CREATE TYPE "subscription_status" AS ENUM ('teste', 'ativa', 'cancelada', 'pendente', 'encerrada');

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "plano" TEXT NOT NULL,
    "status" "subscription_status" NOT NULL,
    "status_antes_cancelar" "subscription_status",
    "iniciada_em" TIMESTAMPTZ(3) NOT NULL,
    "teste_ate" TEXT,
    "periodo_inicio" TEXT NOT NULL,
    "proxima_cobranca" TEXT NOT NULL,
    "dia_ancora" INTEGER NOT NULL,
    "downgrade_para" TEXT,
    "pendente_desde" TEXT,
    "motivo_recusa" TEXT,
    "encerrada_em" TEXT,
    "cartao_final" TEXT NOT NULL,
    "cartao_validade" TEXT NOT NULL,
    "cartao_recusa_renovacao" BOOLEAN NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_charges" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,
    "tipo" TEXT NOT NULL,
    "plano" TEXT NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "motivo" TEXT,
    "cartao_final" TEXT NOT NULL,

    CONSTRAINT "subscription_charges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "subscriptions_session_id_iniciada_em_idx" ON "subscriptions"("session_id", "iniciada_em");

-- CreateIndex
CREATE INDEX "subscription_charges_subscription_id_idx" ON "subscription_charges"("subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_charges_session_id_numero_key" ON "subscription_charges"("session_id", "numero");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_charges" ADD CONSTRAINT "subscription_charges_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_charges" ADD CONSTRAINT "subscription_charges_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

