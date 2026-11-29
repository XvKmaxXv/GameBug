-- AlterTable
ALTER TABLE "test_sessions" ADD COLUMN     "catalog_list_calls" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reviews_created" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "genres" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "genres_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platforms" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "platforms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "games" (
    "id" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "classificacao" TEXT NOT NULL,
    "preco_centavos" INTEGER NOT NULL,
    "aluguel_3_centavos" INTEGER NOT NULL,
    "aluguel_7_centavos" INTEGER NOT NULL,
    "aluguel_14_centavos" INTEGER NOT NULL,
    "planos" TEXT[],
    "lancamento" TIMESTAMPTZ(3) NOT NULL,
    "descricao" TEXT NOT NULL,
    "promo_preco_centavos" INTEGER,
    "promo_dias" INTEGER,
    "destaque" BOOLEAN NOT NULL,
    "search_text" TEXT NOT NULL,

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_genres" (
    "game_id" INTEGER NOT NULL,
    "genre_id" TEXT NOT NULL,

    CONSTRAINT "game_genres_pkey" PRIMARY KEY ("game_id","genre_id")
);

-- CreateTable
CREATE TABLE "game_platforms" (
    "game_id" INTEGER NOT NULL,
    "platform_id" TEXT NOT NULL,

    CONSTRAINT "game_platforms_pkey" PRIMARY KEY ("game_id","platform_id")
);

-- CreateTable
CREATE TABLE "fixed_reviews" (
    "id" INTEGER NOT NULL,
    "game_id" INTEGER NOT NULL,
    "autor" TEXT NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" TEXT NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixed_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_reviews" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "game_id" INTEGER NOT NULL,
    "autor" TEXT NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "games_slug_key" ON "games"("slug");

-- CreateIndex
CREATE INDEX "fixed_reviews_game_id_idx" ON "fixed_reviews"("game_id");

-- CreateIndex
CREATE INDEX "session_reviews_session_id_game_id_idx" ON "session_reviews"("session_id", "game_id");

-- AddForeignKey
ALTER TABLE "game_genres" ADD CONSTRAINT "game_genres_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_genres" ADD CONSTRAINT "game_genres_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_platforms" ADD CONSTRAINT "game_platforms_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_platforms" ADD CONSTRAINT "game_platforms_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_reviews" ADD CONSTRAINT "fixed_reviews_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_reviews" ADD CONSTRAINT "session_reviews_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_reviews" ADD CONSTRAINT "session_reviews_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

