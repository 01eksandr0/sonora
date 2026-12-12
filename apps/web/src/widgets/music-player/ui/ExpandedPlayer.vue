<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { onKeyStroke, useScrollLock } from '@vueuse/core'
import {
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconDisc,
  IconHeart,
  IconMusic,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlaylistAdd,
  IconShare,
  IconUser,
  IconVolume,
  IconVolume2,
} from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { usePlayerStore } from '@/features/player'
import { usePlaylistModalStore } from '@/features/playlists'

const emit = defineEmits<{
  close: []
}>()

const router = useRouter()
const playerStore = usePlayerStore()
const playlistModalStore = usePlaylistModalStore()

const closeButtonRef = ref<HTMLButtonElement | null>(null)
const linkCopied = ref(false)
let copyTimeout: ReturnType<typeof setTimeout> | null = null

const isScrollLocked = useScrollLock(typeof document !== 'undefined' ? document.body : null)
isScrollLocked.value = true

onMounted(() => {
  closeButtonRef.value?.focus()
})

onKeyStroke('Escape', (event) => {
  if (playlistModalStore.addTrackTarget || playlistModalStore.isCreateDialogOpen) {
    return
  }
  event.preventDefault()
  emit('close')
})

const track = computed(() => playerStore.currentTrack)

const coverUrl = computed(() => {
  const cover = track.value?.album?.cover
  return cover?.xl || cover?.large || cover?.medium || cover?.small || null
})

function formatTime(seconds: number): string {
  const s = Math.floor(seconds || 0)
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${String(rem).padStart(2, '0')}`
}

function onSeekClick(event: MouseEvent) {
  const el = event.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  playerStore.seek(ratio * playerStore.duration)
}

function onVolumeClick(event: MouseEvent) {
  const el = event.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  playerStore.setVolume(Math.round(ratio * 100))
}

function openAddToPlaylist() {
  if (!track.value) return
  playlistModalStore.openAddToPlaylist(track.value)
}

function goToArtist() {
  const artistId = track.value?.artist.providerId
  if (!artistId) return
  emit('close')
  router.push({ name: ROUTE_NAMES.artist, params: { id: artistId } })
}

function goToAlbum() {
  const albumId = track.value?.album.providerId
  if (!albumId) return
  emit('close')
  router.push({ name: ROUTE_NAMES.album, params: { id: albumId } })
}

async function handleShare() {
  if (!track.value) return

  const albumId = track.value.album.providerId
  const url = albumId
    ? `${window.location.origin}/app/album/${albumId}?track=${encodeURIComponent(track.value.providerId)}`
    : `${window.location.origin}/app/search?q=${encodeURIComponent(`${track.value.title} ${track.value.artist.name}`)}`

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: track.value.title,
        text: `${track.value.title} — ${track.value.artist.name}`,
        url,
      })
      return
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
  }

  try {
    await navigator.clipboard.writeText(url)
    linkCopied.value = true
    if (copyTimeout) clearTimeout(copyTimeout)
    copyTimeout = setTimeout(() => {
      linkCopied.value = false
    }, 2000)
  } catch {
    // Ignore clipboard failure
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="track"
      class="expanded-player"
      role="dialog"
      aria-modal="true"
      aria-label="Expanded audio player"
    >
      <div
        v-if="coverUrl"
        class="expanded-backdrop"
        :style="{ backgroundImage: `url(${coverUrl})` }"
        aria-hidden="true"
      />
      <div class="expanded-scrim" aria-hidden="true" />

      <div class="expanded-content">
        <header class="expanded-header">
          <button
            ref="closeButtonRef"
            type="button"
            class="collapse-btn"
            aria-label="Collapse player"
            @click="emit('close')"
          >
            <IconChevronDown :size="24" />
          </button>
          <span class="now-playing-label">NOW PLAYING</span>
          <span class="header-spacer" />
        </header>

        <div class="expanded-body">
          <div class="artwork-wrap">
            <img v-if="coverUrl" :src="coverUrl" :alt="track.title" class="expanded-cover" />
            <div v-else class="expanded-cover artwork-empty">
              <IconMusic :size="56" />
            </div>
          </div>

          <div class="track-details">
            <h1>{{ track.title }}</h1>
            <p class="artist-name">{{ track.artist.name }}</p>
            <p v-if="track.album.title" class="album-name">{{ track.album.title }}</p>
          </div>

          <div class="playback-section">
            <div
              class="seekbar-hit-area"
              role="slider"
              aria-label="Seek track"
              @click="onSeekClick"
            >
              <div class="seekbar-track">
                <span :style="{ width: `${playerStore.progressPercent}%` }" />
                <i :style="{ left: `${playerStore.progressPercent}%` }" />
              </div>
            </div>

            <div class="time-row">
              <span>{{ formatTime(playerStore.currentTime) }}</span>
              <span>{{ formatTime(playerStore.duration) }}</span>
            </div>

            <div class="controls-row">
              <div class="transport-controls">
                <button
                  type="button"
                  class="transport-btn"
                  aria-label="Previous"
                  @click="playerStore.previous"
                >
                  <IconChevronLeft :size="28" />
                </button>

                <button
                  type="button"
                  class="play-btn"
                  :aria-label="playerStore.isPlaying ? 'Pause' : 'Play'"
                  @click="playerStore.togglePlay"
                >
                  <IconPlayerPauseFilled v-if="playerStore.isPlaying" :size="26" />
                  <IconPlayerPlayFilled v-else :size="26" />
                </button>

                <button
                  type="button"
                  class="transport-btn"
                  aria-label="Next"
                  @click="playerStore.next"
                >
                  <IconChevronRight :size="28" />
                </button>
              </div>

              <div class="volume-controls">
                <button
                  type="button"
                  class="volume-btn"
                  aria-label="Toggle mute"
                  @click="playerStore.toggleMute"
                >
                  <IconVolume2 v-if="!playerStore.isMuted && playerStore.volume > 0" :size="18" />
                  <IconVolume v-else :size="18" />
                </button>
                <div
                  class="volume-line"
                  role="slider"
                  aria-label="Adjust volume"
                  @click="onVolumeClick"
                >
                  <span :style="{ width: `${playerStore.isMuted ? 0 : playerStore.volume}%` }" />
                </div>
              </div>
            </div>
          </div>

          <div class="actions-bar">
            <button
              type="button"
              class="action-btn"
              :class="{ 'is-liked': playerStore.isLiked }"
              @click="playerStore.toggleLike"
            >
              <IconHeart :size="20" :fill="playerStore.isLiked ? 'currentColor' : 'none'" />
              <span>{{ playerStore.isLiked ? 'Favorited' : 'Favorite' }}</span>
            </button>

            <button type="button" class="action-btn" @click="openAddToPlaylist">
              <IconPlaylistAdd :size="20" />
              <span>Playlist</span>
            </button>

            <button
              type="button"
              class="action-btn"
              :disabled="!track.artist.providerId"
              @click="goToArtist"
            >
              <IconUser :size="20" />
              <span>Artist</span>
            </button>

            <button
              type="button"
              class="action-btn"
              :disabled="!track.album.providerId"
              @click="goToAlbum"
            >
              <IconDisc :size="20" />
              <span>Album</span>
            </button>

            <button type="button" class="action-btn" @click="handleShare">
              <IconCheck v-if="linkCopied" :size="20" />
              <IconShare v-else :size="20" />
              <span>{{ linkCopied ? 'Link copied!' : 'Share' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.expanded-player {
  background: var(--sonora-bg, #0b0b0f);
  color: var(--sonora-text);
  height: 100dvh;
  inset: 0;
  overflow-y: auto;
  padding: max(16px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom));
  position: fixed;
  z-index: 50;
}

.expanded-backdrop {
  background-position: center;
  background-size: cover;
  filter: blur(48px);
  inset: 0;
  opacity: 0.45;
  position: fixed;
  transform: scale(1.1);
}

.expanded-scrim {
  background: rgba(11, 11, 15, 0.84);
  inset: 0;
  position: fixed;
}

.expanded-content {
  display: flex;
  flex-direction: column;
  margin: 0 auto;
  max-width: 680px;
  min-height: 100%;
  position: relative;
  z-index: 1;
}

.expanded-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
  margin-bottom: 20px;
}

.collapse-btn {
  align-items: center;
  background: rgb(255 255 255 / 8%);
  border: 0;
  border-radius: 50%;
  color: var(--sonora-text);
  cursor: pointer;
  display: inline-flex;
  height: 44px;
  justify-content: center;
  width: 44px;
}

.collapse-btn:hover {
  background: rgb(255 255 255 / 14%);
}

.now-playing-label {
  color: var(--sonora-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.header-spacer {
  width: 44px;
}

.expanded-body {
  align-items: center;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 24px;
  justify-content: center;
}

.expanded-cover {
  aspect-ratio: 1;
  border-radius: 16px;
  box-shadow: 0 24px 64px rgb(0 0 0 / 60%);
  object-fit: cover;
  width: min(360px, 72vw, 36dvh);
}

.artwork-empty {
  align-items: center;
  background: var(--sonora-card);
  color: var(--sonora-muted);
  display: flex;
  justify-content: center;
}

.track-details {
  max-width: 100%;
  text-align: center;
}

.track-details h1 {
  font-size: clamp(20px, 3vw, 32px);
  margin: 0 0 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.artist-name {
  color: var(--sonora-text);
  font-size: 15px;
  margin: 0 0 4px;
}

.album-name {
  color: var(--sonora-muted);
  font-size: 13px;
  margin: 0;
}

.playback-section {
  width: 100%;
}

.seekbar-hit-area {
  cursor: pointer;
  padding-block: 10px;
}

.seekbar-track {
  background: #404048;
  border-radius: 5px;
  height: 4px;
  position: relative;
  width: 100%;
}

.seekbar-track span {
  background: var(--sonora-accent);
  border-radius: 5px;
  display: block;
  height: 100%;
  pointer-events: none;
}

.seekbar-track i {
  background: var(--sonora-accent);
  border-radius: 50%;
  height: 12px;
  pointer-events: none;
  position: absolute;
  top: -4px;
  transform: translateX(-50%);
  width: 12px;
}

.time-row {
  color: var(--sonora-muted);
  display: flex;
  font-size: 12px;
  justify-content: space-between;
  margin-bottom: 14px;
}

.controls-row {
  align-items: center;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
}

.transport-controls {
  align-items: center;
  display: flex;
  gap: 20px;
  grid-column: 2;
  justify-content: center;
}

.transport-btn {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--sonora-text);
  cursor: pointer;
  display: inline-flex;
  height: 44px;
  justify-content: center;
  width: 44px;
}

.play-btn {
  align-items: center;
  background: var(--sonora-text);
  border: 0;
  border-radius: 50%;
  color: #111116;
  cursor: pointer;
  display: inline-flex;
  height: 58px;
  justify-content: center;
  width: 58px;
}

.volume-controls {
  align-items: center;
  display: flex;
  gap: 10px;
  grid-column: 3;
  justify-self: end;
}

.volume-btn {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--sonora-muted);
  cursor: pointer;
  display: inline-flex;
  height: 36px;
  justify-content: center;
  width: 36px;
}

.volume-line {
  background: #404048;
  border-radius: 5px;
  cursor: pointer;
  height: 4px;
  overflow: hidden;
  width: 84px;
}

.volume-line span {
  background: var(--sonora-text);
  display: block;
  height: 100%;
  pointer-events: none;
}

.actions-bar {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  width: 100%;
}

.action-btn {
  align-items: center;
  background: rgb(255 255 255 / 6%);
  border: 1px solid #2b2b32;
  border-radius: 10px;
  color: var(--sonora-text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-size: 11px;
  gap: 6px;
  min-height: 56px;
  justify-content: center;
  padding: 8px 6px;
}

.action-btn:hover:not(:disabled) {
  background: rgb(255 255 255 / 12%);
}

.action-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.action-btn.is-liked {
  color: var(--sonora-accent);
}

.collapse-btn:focus-visible,
.transport-btn:focus-visible,
.play-btn:focus-visible,
.volume-btn:focus-visible,
.action-btn:focus-visible {
  outline: 2px solid var(--sonora-accent);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .controls-row {
    grid-template-columns: 1fr;
  }

  .transport-controls {
    grid-column: 1;
  }

  .volume-controls {
    display: none;
  }

  .actions-bar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
