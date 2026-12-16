import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PlaylistSummary, TrackSummary } from '@music-app/shared-types'

export const usePlaylistModalStore = defineStore('playlist-modal', () => {
  const addTrackTarget = ref<TrackSummary | null>(null)
  const isCreateDialogOpen = ref(false)
  const editingPlaylist = ref<PlaylistSummary | null>(null)

  function openAddToPlaylist(track: TrackSummary) {
    addTrackTarget.value = track
  }

  function closeAddToPlaylist() {
    addTrackTarget.value = null
  }

  function openCreatePlaylist() {
    editingPlaylist.value = null
    isCreateDialogOpen.value = true
  }

  function openEditPlaylist(playlist: PlaylistSummary) {
    editingPlaylist.value = playlist
    isCreateDialogOpen.value = true
  }

  function closeCreatePlaylist() {
    isCreateDialogOpen.value = false
    editingPlaylist.value = null
  }

  return {
    addTrackTarget,
    isCreateDialogOpen,
    editingPlaylist,
    openAddToPlaylist,
    closeAddToPlaylist,
    openCreatePlaylist,
    openEditPlaylist,
    closeCreatePlaylist,
  }
})
