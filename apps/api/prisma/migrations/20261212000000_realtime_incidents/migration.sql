-- AlterTable
ALTER TABLE "test_sessions" ADD COLUMN     "notification_seq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "session_notifications" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "link" TEXT,
    "criada_em" TIMESTAMPTZ(3) NOT NULL,
    "lida_em" TIMESTAMPTZ(3),

    CONSTRAINT "session_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_incidents" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "aviso_em" TIMESTAMPTZ(3),
    "inicio" TIMESTAMPTZ(3) NOT NULL,
    "fim" TIMESTAMPTZ(3) NOT NULL,
    "atraso_ms" INTEGER,
    "encerrado_em" TIMESTAMPTZ(3),
    "aviso_publicado" BOOLEAN NOT NULL DEFAULT false,
    "inicio_publicado" BOOLEAN NOT NULL DEFAULT false,
    "fim_publicado" BOOLEAN NOT NULL DEFAULT false,
    "pos_queda_aplicado" BOOLEAN NOT NULL DEFAULT false,
    "chave_cortada" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "session_notifications_session_id_chave_key" ON "session_notifications"("session_id", "chave");

-- CreateIndex
CREATE UNIQUE INDEX "session_notifications_session_id_seq_key" ON "session_notifications"("session_id", "seq");

-- CreateIndex
CREATE INDEX "session_incidents_session_id_inicio_idx" ON "session_incidents"("session_id", "inicio");

-- AddForeignKey
ALTER TABLE "session_notifications" ADD CONSTRAINT "session_notifications_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_incidents" ADD CONSTRAINT "session_incidents_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

