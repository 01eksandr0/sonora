-- Rename name to title to preserve existing playlist names
ALTER TABLE "playlists" RENAME COLUMN "name" TO "title";

-- Add optional playlist cover URL
ALTER TABLE "playlists" ADD COLUMN "cover_url" TEXT;