<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { TrackSummary } from '@music-app/shared-types'
import { IconChevronRight, IconPlayerPlayFilled, IconPlus } from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { AlbumCard } from '@/entities/album'
import { ArtistCard } from '@/entities/artist'
import { PlaylistCard } from '@/entities/playlist'
import { TrackRow } from '@/entities/track'
import { useUserSettingsQuery } from '@/entities/user'
import {
  useFavoriteAlbumsQuery,
  useFavoriteArtistsQuery,
  useInfiniteFavoritesQuery,
} from '@/features/library'
import { usePlayerStore } from '@/features/player'
import { usePlaylistModalStore, usePlaylistsQuery } from '@/features/playlists'
import { TrackMenu } from '@/widgets/track-menu'

const route = useRoute()
const playerStore = usePlayerStore()
const playlistModalStore = usePlaylistModalStore()

const sections = [
  {
    label: 'Favorites',
    route: ROUTE_NAMES.library,
    heading: 'Your favorites',
    emptyTitle: 'Tracks you save will appear here',
    description: 'Keep exploring and your collection will grow with you.',
  },
  {
    label: 'Playlists',
    route: ROUTE_NAMES.playlists,
    heading: 'Your playlists',
    emptyTitle: 'Create a playlist for every mood',
    description: 'Keep exploring and your collection will grow with you.',
  },
  {
    label: 'Albums',
    route: ROUTE_NAMES.albums,
    heading: 'Saved albums',
    emptyTitle: 'Albums you save will appear here',
    description: 'Keep exploring and your collection will grow with you.',
  },
  {
    label: 'Artists',
    route: ROUTE_NAMES.artists,
    heading: 'Followed artists',
    emptyTitle: 'Artists you follow will appear here',
    description: 'Keep exploring and your collection will grow with you.',
  },
]

const currentSection = computed(
  () => sections.find((section) => section.route === route.name) ?? sections[0]!,
)

const isPlaylistsPage = computed(() => route.name === ROUTE_NAMES.playlists)

const playlistsQuery = usePlaylistsQuery()
const playlists = computed(() => playlistsQuery.data.value?.items ?? [])

const favoriteArtistsQuery = useFavoriteArtistsQuery()
const favoriteArtists = computed(() => favoriteArtistsQuery.data.value?.items ?? [])

const favoriteAlbumsQuery = useFavoriteAlbumsQuery()
const favoriteAlbums = computed(() => favoriteAlbumsQuery.data.value?.items ?? [])

const favoritesQuery = useInfiniteFavoritesQuery(50)
const userSettingsQuery = useUserSettingsQuery()
const favorites = computed(() => {
  const items = favoritesQuery.data.value?.pages.flatMap((page) => page.items) ?? []
  return userSettingsQuery.data.value?.hideExplicitTracks
    ? items.filter((track) => !track.explicit)
    : items
})
const totalFavorites = computed(
  () => favoritesQuery.data.value?.pages[0]?.pagination.total ?? favorites.value.length,
)

function onPlayFavorite(track: TrackSummary) {
  playerStore.playTrack(track, { type: 'favorites' })
}

function playAllFavorites() {
  const firstTrack = favorites.value[0]
  if (!firstTrack) return
  playerStore.playTrack(firstTrack, { type: 'favorites' })
}
</script>

<template>
  <main class="content-wrap section-page">
    <p class="eyebrow accent-text">Your library</p>
    <h1>{{ currentSection.heading }}</h1>

    <nav class="search-categories library-tabs" aria-label="Library sections">
      <RouterLink
        v-for="section in sections"
        :key="section.route"
        :to="{ name: section.route }"
        class="library-tab"
        :class="{ 'is-active': route.name === section.route }"
      >
        {{ section.label }}
      </RouterLink>
    </nav>

    <section>
      <!-- Playlists -->
      <template v-if="isPlaylistsPage">
        <div v-if="playlists.length" class="section-heading">
          <h3>{{ playlists.length }} {{ playlists.length === 1 ? 'playlist' : 'playlists' }}</h3>

          <button
            type="button"
            class="primary-button"
            @click="playlistModalStore.openCreatePlaylist()"
          >
            <IconPlus :size="15" />
            Create playlist
          </button>
        </div>

        <p v-if="playlistsQuery.isPending.value" class="status-message">Loading playlists...</p>

        <div v-else-if="playlistsQuery.isError.value" class="status-block">
          <p class="status-message error-message">Could not load playlists. Please try again.</p>
          <button type="button" class="retry-btn" @click="playlistsQuery.refetch()">
            Try again
          </button>
        </div>

        <div v-else-if="playlists.length" class="playlists-grid">
          <PlaylistCard v-for="playlist in playlists" :key="playlist.id" :playlist="playlist" />
        </div>

        <div v-else class="section-empty">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.emptyTitle }}</h2>
          <p>{{ currentSection.description }}</p>
          <button
            type="button"
            class="primary-button"
            @click="playlistModalStore.openCreatePlaylist()"
          >
            <IconPlus :size="15" />
            Create playlist
          </button>
        </div>
      </template>

      <!-- Favorite tracks -->
      <template v-else-if="route.name === ROUTE_NAMES.library">
        <div v-if="favorites.length" class="section-heading">
          <h3>{{ totalFavorites }} {{ totalFavorites === 1 ? 'track' : 'tracks' }}</h3>

          <button type="button" class="primary-button" @click="playAllFavorites">
            <IconPlayerPlayFilled :size="14" />
            Play
          </button>
        </div>

        <p v-if="favoritesQuery.isPending.value" class="status-message">Loading favorites...</p>

        <div v-else-if="favoritesQuery.isError.value" class="status-block">
          <p class="status-message error-message">Could not load favorites. Please try again.</p>
          <button type="button" class="retry-btn" @click="favoritesQuery.refetch()">
            Try again
          </button>
        </div>

        <template v-else-if="favorites.length">
          <div class="track-list favorites-list">
            <TrackRow
              v-for="(track, index) in favorites"
              :key="track.id"
              :track="track"
              :index="index"
              @play="onPlayFavorite"
            >
              <template #actions>
                <TrackMenu :track="track" :is-liked="true" />
              </template>
            </TrackRow>
          </div>

          <div v-if="favoritesQuery.hasNextPage.value" class="load-more-wrap">
            <button
              type="button"
              class="retry-btn"
              :disabled="favoritesQuery.isFetchingNextPage.value"
              @click="favoritesQuery.fetchNextPage()"
            >
              {{ favoritesQuery.isFetchingNextPage.value ? 'Loading...' : 'Load more' }}
            </button>
          </div>
        </template>

        <div v-else class="section-empty">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.emptyTitle }}</h2>
          <p>{{ currentSection.description }}</p>
          <RouterLink class="primary-button" :to="{ name: ROUTE_NAMES.search }">
            Discover music
            <IconChevronRight :size="15" />
          </RouterLink>
        </div>
      </template>

      <!-- Favorite albums -->
      <template v-else-if="route.name === ROUTE_NAMES.albums">
        <div v-if="favoriteAlbums.length" class="section-heading">
          <h3>
            {{ favoriteAlbums.length }} {{ favoriteAlbums.length === 1 ? 'album' : 'albums' }}
          </h3>
        </div>

        <p v-if="favoriteAlbumsQuery.isPending.value" class="status-message">Loading albums...</p>

        <div v-else-if="favoriteAlbumsQuery.isError.value" class="status-block">
          <p class="status-message error-message">Could not load albums. Please try again.</p>
          <button type="button" class="retry-btn" @click="favoriteAlbumsQuery.refetch()">
            Try again
          </button>
        </div>

        <div v-else-if="favoriteAlbums.length" class="saved-items-grid">
          <AlbumCard v-for="album in favoriteAlbums" :key="album.providerId" :album="album" />
        </div>

        <div v-else class="section-empty">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.emptyTitle }}</h2>
          <p>{{ currentSection.description }}</p>
          <RouterLink class="primary-button" :to="{ name: ROUTE_NAMES.search }">
            Discover music
            <IconChevronRight :size="15" />
          </RouterLink>
        </div>
      </template>

      <!-- Favorite artists -->
      <template v-else-if="route.name === ROUTE_NAMES.artists">
        <div v-if="favoriteArtists.length" class="section-heading">
          <h3>
            {{ favoriteArtists.length }} {{ favoriteArtists.length === 1 ? 'artist' : 'artists' }}
          </h3>
        </div>

        <p v-if="favoriteArtistsQuery.isPending.value" class="status-message">Loading artists...</p>

        <div v-else-if="favoriteArtistsQuery.isError.value" class="status-block">
          <p class="status-message error-message">Could not load artists. Please try again.</p>
          <button type="button" class="retry-btn" @click="favoriteArtistsQuery.refetch()">
            Try again
          </button>
        </div>

        <div v-else-if="favoriteArtists.length" class="saved-items-grid">
          <ArtistCard v-for="artist in favoriteArtists" :key="artist.providerId" :artist="artist" />
        </div>

        <div v-else class="section-empty">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.emptyTitle }}</h2>
          <p>{{ currentSection.description }}</p>
          <RouterLink class="primary-button" :to="{ name: ROUTE_NAMES.search }">
            Discover music
            <IconChevronRight :size="15" />
          </RouterLink>
        </div>
      </template>

      <!-- Fallback -->
      <div v-else class="section-empty">
        <div class="empty-orbit"><span /><span /></div>
        <h2>{{ currentSection.emptyTitle }}</h2>
        <p>{{ currentSection.description }}</p>
        <RouterLink class="primary-button" :to="{ name: ROUTE_NAMES.search }">
          Discover music
          <IconChevronRight :size="15" />
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.library-tabs {
  margin: 0 0 36px;
}

.library-tab {
  color: var(--sonora-muted);
  font-size: 12px;
  text-decoration: none;
  transition: color 0.2s ease;
}

.library-tab:hover,
.library-tab.is-active {
  color: var(--sonora-accent);
}

.section-heading .primary-button {
  background: var(--sonora-accent);
  color: #151810;
  font-size: 12px;
  gap: 8px;
  padding: 10px 18px;
}

.section-heading .primary-button:hover {
  background: #e5fc73;
  color: #151810;
}

.playlists-grid {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
}

.saved-items-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 24px;
}

.favorites-list {
  margin-bottom: 24px;
}

.load-more-wrap {
  display: flex;
  justify-content: center;
  padding-bottom: 24px;
}

.status-block {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.retry-btn {
  background: #25252d;
  border: 1px solid #35353d;
  border-radius: 999px;
  color: var(--sonora-text);
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  padding: 8px 18px;
}

.retry-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.status-message {
  color: var(--sonora-muted);
  font-size: 13px;
  padding: 16px 0;
}

.error-message {
  color: #e88b8b;
}

@media (max-width: 640px) {
  .playlists-grid {
    gap: 13px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .saved-items-grid {
    gap: 16px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
