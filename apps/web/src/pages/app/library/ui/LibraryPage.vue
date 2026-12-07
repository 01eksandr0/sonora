<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { TrackSummary } from '@music-app/shared-types'
import { IconArrowUpRight, IconPlayerPlayFilled, IconPlus } from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { PlaylistCard } from '@/entities/playlist'
import { TrackRow } from '@/entities/track'
import { useInfiniteFavoritesQuery } from '@/features/library'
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
    description: 'Tracks you love, all in one place.',
  },
  {
    label: 'Playlists',
    route: ROUTE_NAMES.playlists,
    heading: 'Your playlists',
    description: 'Create playlists and collect your favorite music.',
  },
  {
    label: 'Albums',
    route: ROUTE_NAMES.albums,
    heading: 'Your albums',
    description: 'Albums you have saved will appear here.',
  },
  {
    label: 'Artists',
    route: ROUTE_NAMES.artists,
    heading: 'Your artists',
    description: 'Artists you follow will appear here.',
  },
]

const currentSection = computed(
  () => sections.find((section) => section.route === route.name) ?? sections[0]!,
)

const isPlaylistsPage = computed(() => route.name === ROUTE_NAMES.playlists)

const playlistsQuery = usePlaylistsQuery()
const playlists = computed(() => playlistsQuery.data.value?.items ?? [])

const favoritesQuery = useInfiniteFavoritesQuery(50)
const favorites = computed(
  () => favoritesQuery.data.value?.pages.flatMap((page) => page.items) ?? [],
)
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
  <main class="library-page">
    <header class="library-header">
      <div>
        <span class="eyebrow">YOUR COLLECTION</span>
        <h1>Library</h1>
      </div>

      <nav class="library-nav">
        <RouterLink
          v-for="section in sections"
          :key="section.route"
          :to="{ name: section.route }"
          class="library-nav-link"
          :class="{ active: route.name === section.route }"
        >
          {{ section.label }}
        </RouterLink>
      </nav>
    </header>

    <section class="library-content">
      <template v-if="isPlaylistsPage">
        <div class="page-heading">
          <h2>Your playlists</h2>

          <button
            type="button"
            class="primary-action-btn"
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

        <div v-else class="empty-state">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.heading }}</h2>
          <p>{{ currentSection.description }}</p>

          <button
            type="button"
            class="primary-action-btn"
            @click="playlistModalStore.openCreatePlaylist()"
          >
            <IconPlus :size="15" />
            Create playlist
          </button>
        </div>
      </template>

      <template v-else-if="route.name === ROUTE_NAMES.library">
        <div v-if="favorites.length" class="page-heading">
          <div>
            <h2>Your favorites</h2>
            <p class="section-subtitle">
              {{ totalFavorites }} {{ totalFavorites === 1 ? 'track' : 'tracks' }}
            </p>
          </div>

          <button type="button" class="primary-action-btn" @click="playAllFavorites">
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
          <div class="favorites-list">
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

        <div v-else class="empty-state">
          <div class="empty-orbit"><span /><span /></div>
          <h2>{{ currentSection.heading }}</h2>
          <p>{{ currentSection.description }}</p>

          <RouterLink class="discover-link" :to="{ name: ROUTE_NAMES.search }">
            Discover music
            <IconArrowUpRight :size="15" />
          </RouterLink>
        </div>
      </template>

      <div v-else class="empty-state">
        <div class="empty-orbit"><span /><span /></div>
        <h2>{{ currentSection.heading }}</h2>
        <p>{{ currentSection.description }}</p>

        <RouterLink class="discover-link" :to="{ name: ROUTE_NAMES.search }">
          Discover music
          <IconArrowUpRight :size="15" />
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.library-page {
  margin: 0 auto;
  max-width: 1100px;
  padding: 36px 40px 80px;
}

.library-header {
  align-items: flex-end;
  border-bottom: 1px solid #25252d;
  display: flex;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 32px;
  padding-bottom: 24px;
}

.eyebrow {
  color: var(--sonora-muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.library-header h1 {
  color: var(--sonora-text);
  font-size: 32px;
  font-weight: 700;
  margin: 8px 0 0;
}

.library-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 22px;
}

.library-nav-link {
  color: var(--sonora-muted);
  font-size: 13px;
  text-decoration: none;
  transition: color 0.2s;
}

.library-nav-link:hover,
.library-nav-link.active {
  color: var(--sonora-accent);
}

.library-content {
  min-height: 240px;
}

.page-heading {
  align-items: center;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.page-heading h2 {
  color: var(--sonora-text);
  font-size: 20px;
  margin: 0;
}

.section-subtitle {
  color: var(--sonora-muted);
  font-size: 12px;
  margin: 4px 0 0;
}

.primary-action-btn {
  align-items: center;
  background: var(--sonora-accent);
  border: 0;
  border-radius: 999px;
  color: #12140e;
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  font-weight: 700;
  gap: 6px;
  padding: 9px 18px;
}

.playlists-grid {
  display: grid;
  gap: 24px;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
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

.empty-state {
  align-items: center;
  display: flex;
  flex-direction: column;
  padding: 70px 20px;
  text-align: center;
}

.empty-orbit {
  align-items: center;
  border: 1px solid #30303a;
  border-radius: 50%;
  display: flex;
  height: 64px;
  justify-content: center;
  margin-bottom: 24px;
  position: relative;
  width: 64px;
}

.empty-orbit span {
  background: var(--sonora-accent);
  border-radius: 50%;
  height: 7px;
  position: absolute;
  width: 7px;
}

.empty-orbit span:first-child {
  transform: translateX(-11px);
}

.empty-orbit span:last-child {
  opacity: 0.5;
  transform: translateX(11px);
}

.empty-state h2 {
  color: var(--sonora-text);
  font-size: 18px;
  margin: 0 0 8px;
}

.empty-state p {
  color: var(--sonora-muted);
  font-size: 13px;
  margin: 0 0 20px;
}

.discover-link {
  align-items: center;
  color: var(--sonora-accent);
  display: inline-flex;
  font-size: 12px;
  gap: 6px;
  text-decoration: none;
}

.discover-link:hover {
  text-decoration: underline;
}

@media (max-width: 640px) {
  .library-page {
    padding: 24px 18px 60px;
  }

  .library-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .library-nav {
    gap: 16px;
  }

  .playlists-grid {
    gap: 16px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
