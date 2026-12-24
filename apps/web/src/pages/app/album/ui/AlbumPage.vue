<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { TrackSummary } from '@music-app/shared-types'
import { IconHeart } from '@tabler/icons-vue'
import { TrackRow } from '@/entities/track'
import { useUserSettingsQuery } from '@/entities/user'
import { useAlbum } from '@/features/catalog/model/use-album.query'
import {
  useFavoriteAlbumStatusQuery,
  useFavoriteStatusQuery,
  useToggleFavoriteAlbumMutation,
} from '@/features/library'
import { usePlayerStore } from '@/features/player'
import { TrackMenu } from '@/widgets/track-menu'

const route = useRoute()
const playerStore = usePlayerStore()

const albumId = computed(() => String(route.params.id ?? ''))

const { albumQuery } = useAlbum(albumId)

const album = computed(() => albumQuery.data.value)
const userSettingsQuery = useUserSettingsQuery()
const visibleTracks = computed(() => {
  const tracks = album.value?.tracks ?? []
  return userSettingsQuery.data.value?.hideExplicitTracks
    ? tracks.filter((track) => !track.explicit)
    : tracks
})
const isPending = computed(() => albumQuery.isPending.value)
const isError = computed(() => albumQuery.isError.value)

const favoriteStatusQuery = useFavoriteStatusQuery(() =>
  (album.value?.tracks ?? []).map((track) => track.providerId),
)
const favoriteStatus = computed(() => favoriteStatusQuery.data.value ?? {})

const favoriteAlbumStatusQuery = useFavoriteAlbumStatusQuery(() =>
  album.value ? [album.value.providerId] : [],
)
const isFavoriteAlbum = computed(
  () => favoriteAlbumStatusQuery.data.value?.[album.value?.providerId ?? ''] ?? false,
)

const toggleFavoriteAlbumMutation = useToggleFavoriteAlbumMutation()

async function toggleFavoriteAlbum() {
  if (!album.value || toggleFavoriteAlbumMutation.isPending.value) return

  try {
    await toggleFavoriteAlbumMutation.mutateAsync({
      albumId: album.value.providerId,
      isCurrentlyLiked: isFavoriteAlbum.value,
    })
  } catch {
    // Mutation error is handled by the query layer.
  }
}

function onPlayTrack(track: TrackSummary) {
  playerStore.playTrack(track, { type: 'album', id: albumId.value })
}
</script>

<template>
  <div class="content-wrap section-page">
    <section class="album-hero">
      <img
        v-if="album?.cover.large"
        :src="album.cover.large"
        :alt="`${album.title} cover`"
        class="album-cover"
      />

      <div class="album-info">
        <p class="eyebrow accent-text">Album</p>
        <h1 v-if="album">{{ album.title }}</h1>
        <p v-else-if="isPending">Loading album...</p>
        <p v-else-if="isError">Failed to load album.</p>

        <p v-if="album?.artist">
          {{ album.artist.name }}
        </p>

        <p v-if="album?.releaseDate">
          {{ album.releaseDate.slice(0, 4) }}
        </p>

        <p v-if="album?.tracksCount">{{ album.tracksCount }} tracks</p>
        <button
          v-if="album"
          class="favorite-album-button"
          type="button"
          :disabled="toggleFavoriteAlbumMutation.isPending.value"
          @click="toggleFavoriteAlbum"
        >
          <IconHeart :size="18" :fill="isFavoriteAlbum ? 'currentColor' : 'none'" />
          {{ isFavoriteAlbum ? 'Remove from favorites' : 'Add to favorites' }}
        </button>
      </div>
    </section>

    <section class="album-section">
      <h2>Tracks</h2>

      <p v-if="isPending">Loading tracks...</p>
      <p v-else-if="isError">Failed to load tracks.</p>
      <p v-else-if="!album?.tracks?.length">No tracks found.</p>

      <div v-else class="track-list">
        <TrackRow
          v-for="(track, index) in visibleTracks"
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
  </div>
</template>

<style scoped>
.album-hero {
  display: flex;
  align-items: center;
  gap: 28px;
  margin-bottom: 48px;
}

.album-cover {
  width: 220px;
  height: 220px;
  border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 12px 40px rgb(0 0 0 / 30%);
}

.album-info h1 {
  margin: 8px 0;
  font-size: clamp(36px, 6vw, 64px);
  font-weight: 800;
}

.album-info p {
  color: var(--sonora-muted);
}

.album-section {
  margin-bottom: 48px;
}

.album-section h2 {
  margin-bottom: 20px;
  font-size: 24px;
  font-weight: 700;
}
.favorite-album-button {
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

.favorite-album-button:hover:not(:disabled) {
  border-color: var(--sonora-accent);
  background: rgb(216 243 91 / 8%);
}

.favorite-album-button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

@media (max-width: 600px) {
  .album-hero {
    align-items: flex-start;
    flex-direction: column;
    gap: 20px;
  }

  .album-cover {
    width: 160px;
    height: 160px;
  }
}
</style>
