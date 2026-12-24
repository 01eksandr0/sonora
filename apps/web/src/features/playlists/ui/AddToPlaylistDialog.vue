<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { IconCheck, IconMusic, IconPlus, IconX } from '@tabler/icons-vue'
import { usePlaylistModalStore } from '../model/playlist-modal.store'
import { usePlaylistsQuery } from '../model/use-playlists.query'
import { useAddPlaylistTrackMutation } from '../model/use-add-playlist-track.mutation'
import { useCreatePlaylistMutation } from '../model/use-create-playlist.mutation'
import { useUserSettingsQuery } from '@/entities/user'

const modalStore = usePlaylistModalStore()
const targetTrack = computed(() => modalStore.addTrackTarget)

const playlistsQuery = usePlaylistsQuery(() => targetTrack.value?.providerId)
const addTrackMutation = useAddPlaylistTrackMutation()
const createPlaylistMutation = useCreatePlaylistMutation()
const userSettingsQuery = useUserSettingsQuery()

const isCreatingNew = ref(false)
const newTitle = ref('')
const newDescription = ref('')
const newIsPublic = ref(false)
const pendingPlaylistId = ref<string | null>(null)
const errorMessage = ref('')

watch(targetTrack, () => {
  isCreatingNew.value = false
  newTitle.value = ''
  newDescription.value = ''
  newIsPublic.value = userSettingsQuery.data.value?.defaultPlaylistIsPublic ?? false
  pendingPlaylistId.value = null
  errorMessage.value = ''
})
onKeyStroke('Escape', (event) => {
  if (!targetTrack.value) return
  event.preventDefault()
  modalStore.closeAddToPlaylist()
})

async function handleSelectPlaylist(playlistId: string, containsTrack?: boolean) {
  if (!targetTrack.value || pendingPlaylistId.value || containsTrack) return

  pendingPlaylistId.value = playlistId
  errorMessage.value = ''

  try {
    await addTrackMutation.mutateAsync({
      playlistId,
      data: { trackId: targetTrack.value.providerId },
    })
  } catch {
    errorMessage.value = 'Could not add track to playlist. Please try again.'
  } finally {
    pendingPlaylistId.value = null
  }
}

async function handleCreateAndAdd() {
  if (!targetTrack.value) return

  const title = newTitle.value.trim()
  if (!title) {
    errorMessage.value = 'Playlist name is required.'
    return
  }

  errorMessage.value = ''

  try {
    await createPlaylistMutation.mutateAsync({
      title,
      description: newDescription.value.trim() || undefined,
      isPublic: newIsPublic.value,
      trackId: targetTrack.value.providerId,
    })
    modalStore.closeAddToPlaylist()
  } catch {
    errorMessage.value = 'Could not create playlist. Please try again.'
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="targetTrack"
      class="playlist-modal-overlay"
      @click.self="modalStore.closeAddToPlaylist()"
    >
      <section
        class="playlist-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-to-playlist-title"
      >
        <header class="modal-header">
          <h2 id="add-to-playlist-title">
            {{ isCreatingNew ? 'Create new playlist' : 'Add to playlist' }}
          </h2>
          <button
            type="button"
            class="close-btn"
            aria-label="Close dialog"
            @click="modalStore.closeAddToPlaylist()"
          >
            <IconX :size="18" />
          </button>
        </header>

        <div class="track-preview">
          <img
            v-if="targetTrack.album.cover.small"
            :src="targetTrack.album.cover.small"
            :alt="targetTrack.title"
            class="track-cover"
          />
          <div v-else class="track-cover track-cover-empty">
            <IconMusic :size="18" />
          </div>
          <div class="track-meta">
            <strong>{{ targetTrack.title }}</strong>
            <span>{{ targetTrack.artist.name }}</span>
          </div>
        </div>

        <template v-if="!isCreatingNew">
          <button
            type="button"
            class="create-new-btn"
            @click="
              () => {
                errorMessage = ''
                isCreatingNew = true
              }
            "
          >
            <IconPlus :size="16" />
            Create new playlist
          </button>

          <p v-if="playlistsQuery.isPending.value" class="status-text">Loading playlists...</p>
          <p v-else-if="playlistsQuery.isError.value" class="error-text">
            Could not load playlists.
          </p>

          <div v-else-if="playlistsQuery.data.value?.items.length" class="playlist-options">
            <button
              v-for="playlist in playlistsQuery.data.value.items"
              :key="playlist.id"
              type="button"
              class="playlist-option"
              :class="{ 'is-added': playlist.containsTrack }"
              :disabled="pendingPlaylistId !== null"
              @click="handleSelectPlaylist(playlist.id, playlist.containsTrack)"
            >
              <img
                v-if="playlist.cover?.small"
                :src="playlist.cover.small"
                :alt="playlist.title"
                class="option-cover"
              />
              <div v-else class="option-cover option-cover-empty">
                <IconMusic :size="16" />
              </div>

              <div class="option-info">
                <strong>{{ playlist.title }}</strong>
                <span>{{ playlist.tracksCount }} tracks</span>
              </div>

              <span v-if="pendingPlaylistId === playlist.id" class="option-status">Adding...</span>
              <IconCheck v-else-if="playlist.containsTrack" :size="18" class="added-icon" />
            </button>
          </div>

          <p v-else class="status-text">You don't have any playlists yet.</p>

          <p v-if="errorMessage" class="error-text">{{ errorMessage }}</p>
        </template>

        <form v-else class="create-form" @submit.prevent="handleCreateAndAdd">
          <label class="form-field">
            <span>Title</span>
            <input
              v-model="newTitle"
              type="text"
              placeholder="My playlist"
              maxlength="100"
              required
              :disabled="createPlaylistMutation.isPending.value"
            />
          </label>

          <label class="form-field">
            <span>Description (optional)</span>
            <textarea
              v-model="newDescription"
              placeholder="Add a description..."
              maxlength="500"
              :disabled="createPlaylistMutation.isPending.value"
            />
          </label>

          <label class="checkbox-field">
            <input
              v-model="newIsPublic"
              type="checkbox"
              :disabled="createPlaylistMutation.isPending.value"
            />
            <span>Make playlist public</span>
          </label>

          <p v-if="errorMessage" class="error-text">{{ errorMessage }}</p>

          <div class="form-actions">
            <button
              type="button"
              class="btn-secondary"
              :disabled="createPlaylistMutation.isPending.value"
              @click="
                () => {
                  errorMessage = ''
                  isCreatingNew = false
                }
              "
            >
              Back
            </button>
            <button
              type="submit"
              class="btn-primary"
              :disabled="!newTitle.trim() || createPlaylistMutation.isPending.value"
            >
              {{ createPlaylistMutation.isPending.value ? 'Creating...' : 'Create & Add' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.playlist-modal-overlay {
  align-items: center;
  background: rgb(0 0 0 / 72%);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 20px;
  position: fixed;
  z-index: 70;
}

.playlist-modal {
  background: var(--sonora-surface, #17171e);
  border: 1px solid #2b2b32;
  border-radius: 14px;
  color: var(--sonora-text);
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-height: 85dvh;
  padding: 22px;
  width: min(440px, 92vw);
}

.modal-header {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.modal-header h2 {
  font-size: 18px;
  margin: 0;
}

.close-btn {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: 50%;
  color: var(--sonora-muted);
  cursor: pointer;
  display: inline-flex;
  height: 32px;
  justify-content: center;
  width: 32px;
}

.close-btn:hover {
  background: #25252e;
  color: var(--sonora-text);
}

.track-preview {
  align-items: center;
  background: #121218;
  border: 1px solid #25252e;
  border-radius: 10px;
  display: flex;
  gap: 12px;
  padding: 10px;
}

.track-cover,
.option-cover {
  border-radius: 6px;
  flex-shrink: 0;
  height: 40px;
  object-fit: cover;
  width: 40px;
}

.track-cover-empty,
.option-cover-empty {
  align-items: center;
  background: var(--sonora-card);
  color: var(--sonora-muted);
  display: flex;
  justify-content: center;
}

.track-meta,
.option-info {
  min-width: 0;
}

.track-meta strong,
.track-meta span,
.option-info strong,
.option-info span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.track-meta strong,
.option-info strong {
  font-size: 13px;
}

.track-meta span,
.option-info span {
  color: var(--sonora-muted);
  font-size: 11px;
  margin-top: 2px;
}

.create-new-btn {
  align-items: center;
  background: #22222b;
  border: 1px dashed #3a3a46;
  border-radius: 8px;
  color: var(--sonora-accent);
  cursor: pointer;
  display: flex;
  font-size: 13px;
  font-weight: 600;
  gap: 8px;
  justify-content: center;
  padding: 10px 14px;
}

.create-new-btn:hover {
  background: #292935;
}

.playlist-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.playlist-option {
  align-items: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--sonora-text);
  cursor: pointer;
  display: flex;
  gap: 12px;
  padding: 8px;
  text-align: left;
  width: 100%;
}

.playlist-option:hover:not(:disabled) {
  background: #25252e;
}

.playlist-option.is-added {
  cursor: default;
}

.option-info {
  flex: 1;
}

.added-icon {
  color: var(--sonora-accent);
  flex-shrink: 0;
}

.option-status,
.status-text {
  color: var(--sonora-muted);
  font-size: 12px;
  margin: 4px 0;
}

.error-text {
  color: #ee8068;
  font-size: 12px;
  margin: 0;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-field span {
  color: var(--sonora-muted);
  font-size: 12px;
}

.form-field input,
.form-field textarea {
  background: #121218;
  border: 1px solid #30303a;
  border-radius: 8px;
  color: var(--sonora-text);
  font: inherit;
  font-size: 13px;
  padding: 10px 12px;
}

.form-field textarea {
  min-height: 76px;
  resize: vertical;
}

.checkbox-field {
  align-items: center;
  color: var(--sonora-text);
  cursor: pointer;
  display: flex;
  font-size: 13px;
  gap: 8px;
}

.form-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.btn-secondary,
.btn-primary {
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  padding: 9px 16px;
}

.btn-secondary {
  background: #25252d;
  border: 1px solid #35353d;
  color: var(--sonora-text);
}

.btn-primary {
  background: var(--sonora-accent);
  border: 0;
  color: #12140e;
}

.btn-primary:disabled,
.btn-secondary:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
