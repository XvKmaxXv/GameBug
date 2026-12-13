-- AlterTable
ALTER TABLE "session_events" ADD COLUMN     "chave" TEXT,
ADD COLUMN     "real_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- As linhas antigas ficam com a hora do relógio da sessão (a única que havia).
UPDATE "session_events" SET "real_at" = "at";

-- CreateIndex
CREATE INDEX "session_events_session_id_real_at_idx" ON "session_events"("session_id", "real_at");

-- CreateIndex
CREATE UNIQUE INDEX "session_events_session_id_chave_key" ON "session_events"("session_id", "chave");
