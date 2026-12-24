<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { TrackSummary } from '@music-app/shared-types'
import { IconHeart } from '@tabler/icons-vue'
import { TrackRow } from '@/entities/track'
import { useUserSettingsQuery } from '@/entities/user'
import { AlbumCard } from '@/entities/album'
import { useArtist } from '@/features/catalog/model/use-artist.query'
import {
  useFavoriteArtistStatusQuery,
  useFavoriteStatusQuery,
  useToggleFavoriteArtistMutation,
} from '@/features/library'
import { usePlayerStore } from '@/features/player'
import { TrackMenu } from '@/widgets/track-menu'

const route = useRoute()
const playerStore = usePlayerStore()

const artistId = computed(() => String(route.params.id ?? ''))

const { artistQuery, topTracksQuery, albumsQuery } = useArtist(artistId)

const artist = computed(() => artistQuery.data.value)
const topTracks = computed(() => topTracksQuery.data.value)
const userSettingsQuery = useUserSettingsQuery()
const visibleTopTracks = computed(() => {
  const items = topTracks.value?.items ?? []
  return userSettingsQuery.data.value?.hideExplicitTracks
    ? items.filter((track) => !track.explicit)
    : items
})
const albums = computed(() => albumsQuery.data.value)

const favoriteStatusQuery = useFavoriteStatusQuery(() =>
  (topTracks.value?.items ?? []).map((track) => track.providerId),
)
const favoriteStatus = computed(() => favoriteStatusQuery.data.value ?? {})

const favoriteArtistStatusQuery = useFavoriteArtistStatusQuery(() =>
  artist.value ? [artist.value.providerId] : [],
)
const isFavoriteArtist = computed(
  () => favoriteArtistStatusQuery.data.value?.[artist.value?.providerId ?? ''] ?? false,
)

const toggleFavoriteArtistMutation = useToggleFavoriteArtistMutation()

async function toggleFavoriteArtist() {
  if (!artist.value || toggleFavoriteArtistMutation.isPending.value) return

  try {
    await toggleFavoriteArtistMutation.mutateAsync({
      artistId: artist.value.providerId,
      isCurrentlyLiked: isFavoriteArtist.value,
    })
  } catch {
    // Mutation error is handled by the query layer.
  }
}

const isTopTracksPending = computed(() => topTracksQuery.isPending.value)
const isTopTracksError = computed(() => topTracksQuery.isError.value)

const isAlbumsPending = computed(() => albumsQuery.isPending.value)
const isAlbumsError = computed(() => albumsQuery.isError.value)

function onPlayTrack(track: TrackSummary) {
  playerStore.playTrack(track, { type: 'artist', id: artistId.value })
}
</script>

<template>
  <div class="content-wrap section-page">
    <section class="artist-hero">
      <img
        v-if="artist?.images.medium"
        :src="artist.images.medium"
        :alt="artist.name"
        class="artist-image"
      />

      <div class="artist-info">
        <p class="eyebrow accent-text">Artist</p>
        <h1 v-if="artist">{{ artist.name }}</h1>
        <p v-else-if="artistQuery.isPending">Loading artist...</p>
        <p v-else-if="artistQuery.isError">Failed to load artist.</p>

        <p v-if="artist?.fansCount">{{ artist.fansCount.toLocaleString() }} fans</p>
        <button
          v-if="artist"
          class="favorite-artist-button"
          type="button"
          :disabled="toggleFavoriteArtistMutation.isPending.value"
          @click="toggleFavoriteArtist"
        >
          <IconHeart :size="18" :fill="isFavoriteArtist ? 'currentColor' : 'none'" />
          {{ isFavoriteArtist ? 'Remove from favorites' : 'Add to favorites' }}
        </button>
      </div>
    </section>

    <section class="artist-section">
      <h2>Top Tracks</h2>

      <p v-if="isTopTracksPending">Loading tracks...</p>
      <p v-else-if="isTopTracksError">Failed to load tracks.</p>
      <p v-else-if="!topTracks?.items?.length">No tracks found.</p>
      <div v-else class="track-list">
        <TrackRow
          v-for="(track, index) in visibleTopTracks"
          :key="track.providerId"
          :track="track"
          :index="index"
          @play="onPlayTrack(track)"
        >
          <template #actions>
            <TrackMenu :track="track" :is-liked="favoriteStatus[track.providerId]" />
          </template>
        </TrackRow>
      </div>
    </section>

    <section class="artist-section">
      <h2>Albums</h2>

      <p v-if="isAlbumsPending">Loading albums...</p>
      <p v-else-if="isAlbumsError">Failed to load albums.</p>
      <p v-else-if="!albums?.items?.length">No albums found.</p>
      <div v-else class="albums-grid">
        <AlbumCard v-for="album in albums.items" :key="album.providerId" :album="album" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.artist-hero {
  display: flex;
  align-items: center;
  gap: 28px;
  margin-bottom: 48px;
}

.artist-image {
  width: 220px;
  height: 220px;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: 0 12px 40px rgb(0 0 0 / 30%);
}

.artist-info h1 {
  margin: 8px 0;
  font-size: clamp(36px, 6vw, 64px);
  font-weight: 800;
}

.artist-info p {
  color: var(--sonora-muted);
}

.artist-section {
  margin-bottom: 48px;
}

.artist-section h2 {
  margin-bottom: 20px;
  font-size: 24px;
  font-weight: 700;
}

.albums-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 24px;
}
.favorite-artist-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 10px 16px;
  border: 1px solid var(--sonora-border);
  border-radius: 999px;
  background: transparent;
  color: var(--sonora-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    opacity 0.2s ease;
}

.favorite-artist-button:hover:not(:disabled) {
  border-color: var(--sonora-accent);
  background: rgb(216 243 91 / 8%);
}

.favorite-artist-button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

@media (max-width: 600px) {
  .artist-hero {
    align-items: flex-start;
    flex-direction: column;
    gap: 20px;
  }

  .artist-image {
    width: 160px;
    height: 160px;
  }

  .albums-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
}
</style>
