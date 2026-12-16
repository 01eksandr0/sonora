-- CreateTable
CREATE TABLE "favorite_artists" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" "MusicProvider" NOT NULL DEFAULT 'DEEZER',
    "provider_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "images" JSONB DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_artists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorite_albums" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" "MusicProvider" NOT NULL DEFAULT 'DEEZER',
    "provider_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "artist_provider_id" TEXT NOT NULL,
    "artist_name" TEXT NOT NULL,
    "cover" JSONB DEFAULT '{}',
    "release_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_albums_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "favorite_artists_user_id_created_at_idx" ON "favorite_artists"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "favorite_artists_user_id_provider_provider_id_key" ON "favorite_artists"("user_id", "provider", "provider_id");

-- CreateIndex
CREATE INDEX "favorite_albums_user_id_created_at_idx" ON "favorite_albums"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "favorite_albums_user_id_provider_provider_id_key" ON "favorite_albums"("user_id", "provider", "provider_id");

-- AddForeignKey
ALTER TABLE "favorite_artists" ADD CONSTRAINT "favorite_artists_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_albums" ADD CONSTRAINT "favorite_albums_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
