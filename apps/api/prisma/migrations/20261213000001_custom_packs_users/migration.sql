-- CreateTable
CREATE TABLE "custom_packs" (
    "name" TEXT NOT NULL,
    "bugs" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "custom_packs_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "custom_users" (
    "username" TEXT NOT NULL,
    "pack" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_users_pkey" PRIMARY KEY ("username")
);

-- CreateIndex
CREATE INDEX "custom_users_pack_idx" ON "custom_users"("pack");

