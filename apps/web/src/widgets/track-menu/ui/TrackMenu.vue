<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { onClickOutside, onKeyStroke, useEventListener } from '@vueuse/core'
import type { TrackSummary } from '@music-app/shared-types'
import {
  IconDisc,
  IconDotsVertical,
  IconHeart,
  IconHeartOff,
  IconPlaylistAdd,
  IconTrash,
  IconUser,
} from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { useFavoriteStatusQuery, useToggleFavoriteMutation } from '@/features/library'
import { usePlayerStore } from '@/features/player'
import { usePlaylistModalStore, useRemovePlaylistTrackMutation } from '@/features/playlists'

const props = defineProps<{
  track: TrackSummary
  isLiked?: boolean
  playlistId?: string
}>()

const router = useRouter()
const playerStore = usePlayerStore()
const playlistModalStore = usePlaylistModalStore()
const toggleFavoriteMutation = useToggleFavoriteMutation()
const removePlaylistTrackMutation = useRemovePlaylistTrackMutation()

const isOpen = ref(false)
const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLDivElement | null>(null)
const menuStyle = ref<{ top: string; left: string }>({ top: '0px', left: '0px' })

const fallbackStatusQuery = useFavoriteStatusQuery(() =>
  props.isLiked === undefined && isOpen.value ? [props.track.providerId] : [],
)

const currentlyLiked = computed(() => {
  if (props.isLiked !== undefined) return props.isLiked
  return Boolean(fallbackStatusQuery.data.value?.[props.track.providerId])
})

function updatePosition() {
  const trigger = triggerRef.value
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const menuWidth = 220
  const menuHeight = props.playlistId ? 225 : 185
  const spaceBelow = window.innerHeight - rect.bottom

  const top =
    spaceBelow < menuHeight + 12
      ? Math.max(8, rect.top - menuHeight - 6)
      : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 6)
  const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth))

  menuStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
  }
}

async function toggleMenu() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    await nextTick()
    updatePosition()
  }
}

function closeMenu() {
  isOpen.value = false
}

onClickOutside(menuRef, closeMenu, { ignore: [triggerRef] })

onKeyStroke('Escape', () => {
  if (isOpen.value) closeMenu()
})

useEventListener(window, 'scroll', closeMenu, true)
useEventListener(window, 'resize', closeMenu)

async function handleToggleFavorite() {
  const nextLiked = !currentlyLiked.value
  closeMenu()

  try {
    await toggleFavoriteMutation.mutateAsync({
      trackId: props.track.providerId,
      isCurrentlyLiked: !nextLiked,
    })

    if (playerStore.currentTrack?.providerId === props.track.providerId) {
      playerStore.setLiked(nextLiked)
    }
  } catch {
    // Error handled by mutation state
  }
}

function handleAddToPlaylist() {
  closeMenu()
  playlistModalStore.openAddToPlaylist(props.track)
}

async function handleRemoveFromPlaylist() {
  if (!props.playlistId) return
  closeMenu()

  try {
    await removePlaylistTrackMutation.mutateAsync({
      playlistId: props.playlistId,
      trackId: props.track.providerId,
    })
  } catch {
    // Error handled by mutation state
  }
}

function goToArtist() {
  if (!props.track.artist.providerId) return
  closeMenu()
  router.push({ name: ROUTE_NAMES.artist, params: { id: props.track.artist.providerId } })
}

function goToAlbum() {
  if (!props.track.album.providerId) return
  closeMenu()
  router.push({ name: ROUTE_NAMES.album, params: { id: props.track.album.providerId } })
}
</script>

<template>
  <button
    ref="triggerRef"
    type="button"
    class="track-menu-btn"
    aria-label="Track options"
    :aria-expanded="isOpen"
    @click.stop="toggleMenu"
  >
    <IconDotsVertical :size="18" />
  </button>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="menuRef"
      class="track-menu-popup"
      :style="menuStyle"
      role="menu"
      @click.stop
    >
      <button type="button" class="menu-item" role="menuitem" @click="handleToggleFavorite">
        <IconHeartOff v-if="currentlyLiked" :size="16" />
        <IconHeart v-else :size="16" />
        <span>{{ currentlyLiked ? 'Remove from favorites' : 'Add to favorites' }}</span>
      </button>

      <button type="button" class="menu-item" role="menuitem" @click="handleAddToPlaylist">
        <IconPlaylistAdd :size="16" />
        <span>Add to playlist</span>
      </button>

      <button
        v-if="playlistId"
        type="button"
        class="menu-item danger"
        role="menuitem"
        @click="handleRemoveFromPlaylist"
      >
        <IconTrash :size="16" />
        <span>Remove from playlist</span>
      </button>

      <div class="menu-divider" />

      <button
        type="button"
        class="menu-item"
        role="menuitem"
        :disabled="!track.artist.providerId"
        @click="goToArtist"
      >
        <IconUser :size="16" />
        <span>Go to artist</span>
      </button>

      <button
        type="button"
        class="menu-item"
        role="menuitem"
        :disabled="!track.album.providerId"
        @click="goToAlbum"
      >
        <IconDisc :size="16" />
        <span>Go to album</span>
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.track-menu-btn {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 50%;
  color: var(--sonora-muted);
  cursor: pointer;
  display: inline-flex;
  height: 32px;
  justify-content: center;
  transition:
    background 0.15s ease,
    color 0.15s ease;
  width: 32px;
}

.track-menu-btn:hover {
  background: #25252e;
  color: var(--sonora-text);
}

.track-menu-popup {
  background: var(--sonora-surface, #17171e);
  border: 1px solid #2b2b32;
  border-radius: 10px;
  box-shadow: 0 12px 32px rgb(0 0 0 / 55%);
  display: flex;
  flex-direction: column;
  padding: 6px;
  position: fixed;
  width: 220px;
  z-index: 80;
}

.menu-item {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: var(--sonora-text);
  cursor: pointer;
  display: flex;
  font-size: 13px;
  gap: 10px;
  padding: 9px 10px;
  text-align: left;
  width: 100%;
}

.menu-item:hover:not(:disabled) {
  background: #25252e;
}

.menu-item:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.menu-item.danger {
  color: #ee8068;
}

.menu-divider {
  background: #25252e;
  height: 1px;
  margin: 4px 6px;
}
</style>
