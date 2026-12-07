-- CreateTable
CREATE TABLE "session_profiles" (
    "session_id" UUID NOT NULL,
    "nome_exibicao" TEXT NOT NULL,
    "bio" TEXT NOT NULL DEFAULT '',
    "ofertas_email" BOOLEAN NOT NULL DEFAULT false,
    "avisos" BOOLEAN NOT NULL DEFAULT true,
    "esconder_18" BOOLEAN NOT NULL DEFAULT false,
    "perfil_publico" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_profiles_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "session_avatars" (
    "session_id" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_avatars_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "wishlist_items" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "posicao" INTEGER NOT NULL,
    "adicionado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishlist_additions" (
    "id" SERIAL NOT NULL,
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wishlist_additions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wishlist_items_session_id_posicao_idx" ON "wishlist_items"("session_id", "posicao");

-- CreateIndex
CREATE INDEX "wishlist_additions_session_id_at_idx" ON "wishlist_additions"("session_id", "at");

-- AddForeignKey
ALTER TABLE "session_profiles" ADD CONSTRAINT "session_profiles_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_avatars" ADD CONSTRAINT "session_avatars_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_additions" ADD CONSTRAINT "wishlist_additions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_additions" ADD CONSTRAINT "wishlist_additions_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

