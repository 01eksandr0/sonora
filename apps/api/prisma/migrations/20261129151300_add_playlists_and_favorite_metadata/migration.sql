-- AlterTable
ALTER TABLE "favorite_tracks" ADD COLUMN     "album_provider_id" TEXT,
ADD COLUMN     "artist_provider_id" TEXT,
ADD COLUMN     "cover" JSONB DEFAULT '{}',
ADD COLUMN     "explicit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "title_version" TEXT;
