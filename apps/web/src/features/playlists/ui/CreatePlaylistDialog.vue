<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { IconX } from '@tabler/icons-vue'
import { usePlaylistModalStore } from '../model/playlist-modal.store'
import { useCreatePlaylistMutation } from '../model/use-create-playlist.mutation'
import { useUpdatePlaylistMutation } from '../model/use-update-playlist.mutation'
import { useUserSettingsQuery } from '@/entities/user'

const modalStore = usePlaylistModalStore()
const createPlaylistMutation = useCreatePlaylistMutation()
const updatePlaylistMutation = useUpdatePlaylistMutation()
const userSettingsQuery = useUserSettingsQuery()

const isOpen = computed(() => modalStore.isCreateDialogOpen)
const isEditing = computed(() => modalStore.editingPlaylist !== null)

const title = ref('')
const description = ref('')
const isPublic = ref(false)
const errorMessage = ref('')

const isPending = computed(
  () => createPlaylistMutation.isPending.value || updatePlaylistMutation.isPending.value,
)

watch(
  () => [modalStore.isCreateDialogOpen, modalStore.editingPlaylist] as const,
  ([open, playlist]) => {
    if (!open) return

    title.value = playlist?.title ?? ''
    description.value = playlist?.description ?? ''
    isPublic.value =
      playlist?.isPublic ?? userSettingsQuery.data.value?.defaultPlaylistIsPublic ?? false
    errorMessage.value = ''
  },
)

onKeyStroke('Escape', (event) => {
  if (!isOpen.value) return
  event.preventDefault()
  modalStore.closeCreatePlaylist()
})

async function handleSubmit() {
  const trimmedTitle = title.value.trim()
  if (!trimmedTitle) {
    errorMessage.value = 'Playlist name is required.'
    return
  }

  errorMessage.value = ''

  try {
    if (modalStore.editingPlaylist) {
      await updatePlaylistMutation.mutateAsync({
        id: modalStore.editingPlaylist.id,
        data: {
          title: trimmedTitle,
          description: description.value.trim() || null,
          isPublic: isPublic.value,
        },
      })
    } else {
      await createPlaylistMutation.mutateAsync({
        title: trimmedTitle,
        description: description.value.trim() || undefined,
        isPublic: isPublic.value,
      })
    }

    modalStore.closeCreatePlaylist()
  } catch {
    errorMessage.value = modalStore.editingPlaylist
      ? 'Could not update playlist. Please try again.'
      : 'Could not create playlist. Please try again.'
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="playlist-modal-overlay"
      @click.self="modalStore.closeCreatePlaylist()"
    >
      <section
        class="playlist-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-playlist-title"
      >
        <header class="modal-header">
          <h2 id="create-playlist-title">
            {{ isEditing ? 'Edit playlist' : 'Create playlist' }}
          </h2>
          <button
            type="button"
            class="close-btn"
            aria-label="Close dialog"
            @click="modalStore.closeCreatePlaylist()"
          >
            <IconX :size="18" />
          </button>
        </header>

        <form class="create-form" @submit.prevent="handleSubmit">
          <label class="form-field">
            <span>Title</span>
            <input
              v-model="title"
              type="text"
              placeholder="My playlist"
              maxlength="100"
              required
              :disabled="isPending"
            />
          </label>

          <label class="form-field">
            <span>Description (optional)</span>
            <textarea
              v-model="description"
              placeholder="Add a description..."
              maxlength="500"
              :disabled="isPending"
            />
          </label>

          <label class="checkbox-field">
            <input v-model="isPublic" type="checkbox" :disabled="isPending" />
            <span>Public playlist</span>
          </label>

          <p v-if="errorMessage" class="error-text">{{ errorMessage }}</p>

          <div class="form-actions">
            <button
              type="button"
              class="btn-secondary"
              :disabled="isPending"
              @click="modalStore.closeCreatePlaylist()"
            >
              Cancel
            </button>
            <button type="submit" class="btn-primary" :disabled="!title.trim() || isPending">
              {{
                isPending
                  ? isEditing
                    ? 'Saving...'
                    : 'Creating...'
                  : isEditing
                    ? 'Save changes'
                    : 'Create'
              }}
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
  min-height: 84px;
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

.error-text {
  color: #ee8068;
  font-size: 12px;
  margin: 0;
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
