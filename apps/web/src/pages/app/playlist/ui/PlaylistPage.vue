<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError } from '@music-app/api-client'
import type { TrackSummary } from '@music-app/shared-types'
import {
  IconCheck,
  IconChevronRight,
  IconEdit,
  IconLock,
  IconMusic,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconShare,
  IconTrash,
  IconWorld,
} from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { TrackRow } from '@/entities/track'
import { useUserSettingsQuery } from '@/entities/user'
import { useFavoriteStatusQuery } from '@/features/library'
import { usePlayerStore } from '@/features/player'
import {
  useDeletePlaylistMutation,
  usePlaylistModalStore,
  usePlaylistQuery,
  useReorderPlaylistTracksMutation,
} from '@/features/playlists'
import { TrackMenu } from '@/widgets/track-menu'

const route = useRoute()
const router = useRouter()
const playerStore = usePlayerStore()
const playlistModalStore = usePlaylistModalStore()

const playlistId = computed(() => String(route.params.id ?? ''))
const playlistQuery = usePlaylistQuery(playlistId)
const playlist = computed(() => playlistQuery.data.value)
const userSettingsQuery = useUserSettingsQuery()
const visiblePlaylistTracks = computed(() => {
  const items = playlist.value?.tracks ?? []
  return userSettingsQuery.data.value?.hideExplicitTracks
    ? items.filter((item) => !item.track.explicit)
    : items
})

const favoriteStatusQuery = useFavoriteStatusQuery(() =>
  (playlist.value?.tracks ?? []).map((item) => item.track.providerId),
)
const favoriteStatus = computed(() => favoriteStatusQuery.data.value ?? {})

const deletePlaylistMutation = useDeletePlaylistMutation()
const reorderTracksMutation = useReorderPlaylistTracksMutation()

const isDeleteDialogOpen = ref(false)
const playlistError = ref('')
const shareMessage = ref('')
let shareTimer: ReturnType<typeof setTimeout> | null = null

const errorStatus = computed(() => {
  const err = playlistQuery.error.value
  return err instanceof ApiError ? err.status : null
})

const isPlayingThisPlaylist = computed(
  () =>
    playerStore.context?.type === 'playlist' &&
    playerStore.context.id === playlistId.value &&
    playerStore.isPlaying,
)

const totalDurationLabel = computed(() => {
  const tracks = playlist.value?.tracks ?? []
  const totalSec = tracks.reduce((sum, item) => sum + item.track.duration, 0)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return mins > 0 ? `${mins} min ${secs} sec` : `${secs} sec`
})

const heroCoverUrl = computed(() => {
  const cover = playlist.value?.cover
  return cover?.large || cover?.medium || cover?.xl || cover?.small || null
})

function onPlayTrack(track: TrackSummary) {
  playerStore.playTrack(track, { type: 'playlist', id: playlistId.value })
}

function togglePlayPlaylist() {
  if (!playlist.value?.tracks.length) return

  if (
    playerStore.context?.type === 'playlist' &&
    playerStore.context.id === playlistId.value &&
    playerStore.currentTrack
  ) {
    playerStore.togglePlay()
    return
  }

  const firstTrack = playlist.value.tracks[0]?.track
  if (firstTrack) {
    onPlayTrack(firstTrack)
  }
}

async function handleShare() {
  if (!playlist.value) return

  const url = `${window.location.origin}/app/playlist/${playlist.value.id}`

  if (typeof navigator.share === 'function' && playlist.value.isPublic) {
    try {
      await navigator.share({
        title: playlist.value.title,
        url,
      })
      return
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
  }

  try {
    await navigator.clipboard.writeText(url)
    shareMessage.value = playlist.value.isPublic
      ? 'Link copied!'
      : 'Link copied. Only you can open it while this playlist is private.'
    if (shareTimer) clearTimeout(shareTimer)
    shareTimer = setTimeout(() => {
      shareMessage.value = ''
    }, 4000)
  } catch {
    shareMessage.value = 'Could not copy link.'
  }
}

function openEdit() {
  if (!playlist.value) return
  playlistModalStore.openEditPlaylist(playlist.value)
}

async function confirmDeletePlaylist() {
  try {
    await deletePlaylistMutation.mutateAsync(playlistId.value)
    isDeleteDialogOpen.value = false
    await router.push({ name: ROUTE_NAMES.playlists })
  } catch {
    playlistError.value = 'Could not delete playlist.'
    isDeleteDialogOpen.value = false
  }
}

const draggedTrackId = ref<string | null>(null)
const dragOverTrackId = ref<string | null>(null)

function startTrackDrag(event: DragEvent, trackId: string) {
  if (!playlist.value?.isOwner) return
  draggedTrackId.value = trackId

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', trackId)
  }
}

function setTrackDropTarget(event: DragEvent, trackId: string) {
  if (!playlist.value?.isOwner) return
  event.preventDefault()
  dragOverTrackId.value = trackId

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
}

async function dropTrack(targetTrackId: string) {
  const sourceTrackId = draggedTrackId.value
  const currentTracks = playlist.value?.tracks

  dragOverTrackId.value = null

  if (
    !playlist.value?.isOwner ||
    !sourceTrackId ||
    !currentTracks ||
    sourceTrackId === targetTrackId
  ) {
    draggedTrackId.value = null
    return
  }

  const tracks = [...currentTracks]
  const sourceIndex = tracks.findIndex((item) => item.track.providerId === sourceTrackId)
  const targetIndex = tracks.findIndex((item) => item.track.providerId === targetTrackId)

  if (sourceIndex === -1 || targetIndex === -1) {
    draggedTrackId.value = null
    return
  }

  const [movedTrack] = tracks.splice(sourceIndex, 1)
  if (!movedTrack) {
    draggedTrackId.value = null
    return
  }

  tracks.splice(targetIndex, 0, movedTrack)
  draggedTrackId.value = null

  try {
    await reorderTracksMutation.mutateAsync({
      playlistId: playlistId.value,
      data: {
        trackIds: tracks.map((item) => item.track.providerId),
      },
    })
  } catch {
    playlistError.value = 'Could not reorder playlist tracks.'
  }
}

function finishTrackDrag() {
  draggedTrackId.value = null
  dragOverTrackId.value = null
}
</script>

<template>
  <main class="content-wrap section-page playlist-page">
    <p v-if="playlistQuery.isPending.value" class="status-text">Loading playlist...</p>

    <div v-else-if="playlistQuery.isError.value" class="error-screen">
      <template v-if="errorStatus === 403">
        <h1>This playlist is private</h1>
        <p>You don't have permission to view this playlist.</p>
        <RouterLink :to="{ name: ROUTE_NAMES.library }" class="back-link">
          Back to Library
        </RouterLink>
      </template>

      <template v-else-if="errorStatus === 404">
        <h1>Playlist not found</h1>
        <p>This playlist may have been deleted or the link is invalid.</p>
        <RouterLink :to="{ name: ROUTE_NAMES.playlists }" class="back-link">
          Back to Playlists
        </RouterLink>
      </template>

      <template v-else>
        <h1>Could not load playlist</h1>
        <p>Something went wrong while loading this playlist.</p>
        <button type="button" class="action-btn" @click="playlistQuery.refetch()">Try again</button>
      </template>
    </div>

    <template v-else-if="playlist">
      <section class="playlist-hero">
        <img
          v-if="heroCoverUrl"
          :src="heroCoverUrl"
          :alt="`${playlist.title} cover`"
          class="hero-cover"
        />
        <div v-else class="hero-cover hero-cover-empty">
          <IconMusic :size="56" />
        </div>

        <div class="hero-info">
          <div class="eyebrow-row">
            <span class="eyebrow">PLAYLIST</span>
            <span class="visibility-badge">
              <IconWorld v-if="playlist.isPublic" :size="13" />
              <IconLock v-else :size="13" />
              {{ playlist.isPublic ? 'Public' : 'Private' }}
            </span>
          </div>

          <h1>{{ playlist.title }}</h1>

          <p v-if="playlist.description" class="description">
            {{ playlist.description }}
          </p>

          <p class="track-meta-line">
            {{ playlist.tracksCount }} {{ playlist.tracksCount === 1 ? 'track' : 'tracks' }}
            <template v-if="playlist.tracks.length"> · {{ totalDurationLabel }}</template>
          </p>

          <div class="playlist-actions">
            <button
              type="button"
              class="primary-button"
              :disabled="!playlist.tracks.length"
              @click="togglePlayPlaylist"
            >
              <IconPlayerPauseFilled v-if="isPlayingThisPlaylist" :size="15" />
              <IconPlayerPlayFilled v-else :size="15" />
              {{ isPlayingThisPlaylist ? 'Pause' : 'Play' }}
            </button>

            <button type="button" class="action-btn" @click="handleShare">
              <IconCheck v-if="shareMessage" :size="16" />
              <IconShare v-else :size="16" />
              Share
            </button>

            <template v-if="playlist.isOwner">
              <button type="button" class="action-btn" @click="openEdit">
                <IconEdit :size="16" />
                Edit
              </button>

              <button type="button" class="action-btn danger" @click="isDeleteDialogOpen = true">
                <IconTrash :size="16" />
                Delete
              </button>
            </template>
          </div>

          <p v-if="shareMessage" class="share-hint">
            {{ shareMessage }}
            <button
              v-if="playlist.isOwner && !playlist.isPublic"
              type="button"
              class="inline-edit-link"
              @click="openEdit"
            >
              Make public
            </button>
          </p>
        </div>
      </section>

      <p v-if="playlistError" class="playlist-error">
        {{ playlistError }}
      </p>

      <div v-if="visiblePlaylistTracks.length" class="track-list">
        <div
          v-for="(item, index) in visiblePlaylistTracks"
          :key="item.id"
          class="track-drag-wrap"
          :class="{
            'is-dragging': draggedTrackId === item.track.providerId,
            'is-drag-over': dragOverTrackId === item.track.providerId,
          }"
          :draggable="playlist.isOwner"
          @dragstart="startTrackDrag($event, item.track.providerId)"
          @dragover="setTrackDropTarget($event, item.track.providerId)"
          @drop.prevent="dropTrack(item.track.providerId)"
          @dragend="finishTrackDrag"
        >
          <TrackRow :track="item.track" :index="index" @play="onPlayTrack">
            <template #actions>
              <TrackMenu
                :track="item.track"
                :is-liked="favoriteStatus[item.track.providerId]"
                :playlist-id="playlist.isOwner ? playlist.id : undefined"
              />
            </template>
          </TrackRow>
        </div>
      </div>

      <div v-else class="section-empty">
        <div class="empty-orbit"><span /><span /></div>
        <h2>No tracks in this playlist yet</h2>
        <p>Find songs you love and add them here.</p>
        <RouterLink :to="{ name: ROUTE_NAMES.search }" class="primary-button">
          Find music to add
          <IconChevronRight :size="15" />
        </RouterLink>
      </div>

      <Teleport to="body">
        <div
          v-if="isDeleteDialogOpen"
          class="modal-overlay"
          @click.self="isDeleteDialogOpen = false"
        >
          <section
            class="delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
          >
            <h2 id="delete-dialog-title">Delete playlist?</h2>

            <p>
              Are you sure you want to delete
              <strong>{{ playlist.title }}</strong
              >? This action cannot be undone.
            </p>

            <div class="dialog-actions">
              <button type="button" class="action-btn" @click="isDeleteDialogOpen = false">
                Cancel
              </button>

              <button
                type="button"
                class="action-btn danger"
                :disabled="deletePlaylistMutation.isPending.value"
                @click="confirmDeletePlaylist"
              >
                {{ deletePlaylistMutation.isPending.value ? 'Deleting...' : 'Delete' }}
              </button>
            </div>
          </section>
        </div>
      </Teleport>
    </template>
  </main>
</template>

<style scoped>
.playlist-page {
  color: var(--sonora-text);
}

.status-text {
  color: var(--sonora-muted);
  font-size: 13px;
}

.error-screen {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 80px 20px;
  text-align: center;
}

.error-screen h1 {
  font-size: 24px;
  margin: 0;
}

.error-screen p {
  color: var(--sonora-muted);
  font-size: 14px;
  margin: 0;
}

.back-link {
  background: var(--sonora-accent);
  border-radius: 999px;
  color: #12140e;
  font-size: 12px;
  font-weight: 700;
  margin-top: 8px;
  padding: 10px 20px;
  text-decoration: none;
}

.playlist-hero {
  align-items: flex-end;
  display: flex;
  gap: 28px;
  margin-bottom: 36px;
}

.hero-cover {
  border-radius: 18px;
  box-shadow: 0 12px 40px rgb(0 0 0 / 35%);
  flex-shrink: 0;
  height: 220px;
  object-fit: cover;
  width: 220px;
}

.hero-cover-empty {
  align-items: center;
  background: var(--sonora-card);
  color: var(--sonora-accent);
  display: flex;
  justify-content: center;
}

.hero-info {
  min-width: 0;
}

.eyebrow-row {
  align-items: center;
  display: flex;
  gap: 12px;
}

.eyebrow {
  color: var(--sonora-accent);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.visibility-badge {
  align-items: center;
  background: #202028;
  border: 1px solid #32323c;
  border-radius: 999px;
  color: var(--sonora-muted);
  display: inline-flex;
  font-size: 11px;
  gap: 5px;
  padding: 3px 10px;
}

.hero-info h1 {
  font-size: clamp(28px, 5vw, 52px);
  letter-spacing: -0.05em;
  margin: 10px 0;
}

.description,
.track-meta-line {
  color: var(--sonora-muted);
  font-size: 13px;
  margin: 0 0 8px;
}

.playlist-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}

.primary-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
  transform: none;
}

.action-btn {
  align-items: center;
  background: #25252d;
  border: 1px solid #35353d;
  border-radius: 999px;
  color: var(--sonora-text);
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  font-weight: 600;
  gap: 6px;
  padding: 9px 16px;
}

.action-btn.danger {
  color: #ee8068;
}

.action-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.share-hint {
  color: var(--sonora-muted);
  font-size: 12px;
  margin: 12px 0 0;
}

.inline-edit-link {
  background: none;
  border: 0;
  color: var(--sonora-accent);
  cursor: pointer;
  font: inherit;
  margin-left: 6px;
  padding: 0;
  text-decoration: underline;
}

.playlist-error {
  color: #ee8068;
  font-size: 12px;
}

.track-list {
  display: flex;
  flex-direction: column;
}

.track-drag-wrap {
  border-radius: 6px;
  transition:
    opacity 150ms ease,
    background-color 150ms ease;
}

.track-drag-wrap.is-dragging {
  opacity: 0.45;
}

.track-drag-wrap.is-drag-over {
  background: #1b1b24;
  outline: 1px solid var(--sonora-accent);
}

.modal-overlay {
  align-items: center;
  background: rgb(0 0 0 / 72%);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 20px;
  position: fixed;
  z-index: 80;
}

.delete-dialog {
  background: var(--sonora-surface, #17171e);
  border: 1px solid #35353d;
  border-radius: 12px;
  max-width: 420px;
  padding: 24px;
  width: 100%;
}

.delete-dialog h2 {
  color: var(--sonora-text);
  font-size: 20px;
  margin: 0 0 10px;
}

.delete-dialog p {
  color: var(--sonora-muted);
  font-size: 13px;
  line-height: 1.5;
  margin: 0 0 20px;
}

.dialog-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .playlist-hero {
    align-items: flex-start;
    flex-direction: column;
  }

  .hero-cover {
    height: 160px;
    width: 160px;
  }
}
</style>
