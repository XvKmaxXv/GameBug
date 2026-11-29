-- CreateTable
CREATE TABLE "test_sessions" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "seed" TEXT,
    "active_bugs" TEXT[],
    "nonce" TEXT NOT NULL,
    "clock_offset_seconds" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "test_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_events" (
    "id" SERIAL NOT NULL,
    "session_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "area" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "session_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_sessions_username_started_at_idx" ON "test_sessions"("username", "started_at");

-- CreateIndex
CREATE INDEX "session_events_session_id_at_idx" ON "session_events"("session_id", "at");

-- AddForeignKey
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- O relógio de teste só anda para frente.
ALTER TABLE "test_sessions" ADD CONSTRAINT "test_sessions_clock_offset_nonnegative" CHECK ("clock_offset_seconds" >= 0);
