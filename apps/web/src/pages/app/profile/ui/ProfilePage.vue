<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ApiError } from '@music-app/api-client'
import { IconSettings } from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { useSessionStore } from '@/features/auth'
import { useAvatarMutations, useUpdateProfileMutation } from '@/features/profile'

const session = useSessionStore()
const updateProfileMutation = useUpdateProfileMutation()
const { uploadAvatarMutation, deleteAvatarMutation } = useAvatarMutations()

const displayName = computed(
  () => session.user?.profile?.displayName || session.user?.email || 'Listener',
)
const avatarUrl = computed(() => session.user?.profile?.avatarUrl ?? null)
const initial = computed(() => displayName.value.slice(0, 1).toUpperCase())

const nameInput = ref('')
const selectedFile = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const errorMessage = ref('')
const successMessage = ref('')

const isPending = computed(
  () =>
    updateProfileMutation.isPending.value ||
    uploadAvatarMutation.isPending.value ||
    deleteAvatarMutation.isPending.value,
)

watch(
  () => session.user?.profile,
  (profile) => {
    nameInput.value = profile?.displayName ?? ''
  },
  { immediate: true },
)

function getApiMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.body && typeof error.body === 'object') {
    const message = (error.body as { message?: unknown }).message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0]
  }
  return fallback
}

function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  errorMessage.value = ''
  successMessage.value = ''

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']

  if (!allowedTypes.includes(file.type)) {
    errorMessage.value = 'Choose a JPEG, PNG or WebP image.'
    input.value = ''
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    errorMessage.value = 'Image must not exceed 5 MB.'
    input.value = ''
    return
  }

  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)

  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
}

function clearSelectedFile() {
  selectedFile.value = null

  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }

  if (fileInput.value) fileInput.value.value = ''
}

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

async function handleSaveProfile() {
  if (isPending.value) return

  errorMessage.value = ''
  successMessage.value = ''

  const trimmedName = nameInput.value.trim()

  if (trimmedName.length < 2 || trimmedName.length > 50) {
    errorMessage.value = 'Display name must be between 2 and 50 characters.'
    return
  }

  try {
    await updateProfileMutation.mutateAsync({ displayName: trimmedName })

    if (selectedFile.value) {
      await uploadAvatarMutation.mutateAsync(selectedFile.value)
      clearSelectedFile()
    }

    successMessage.value = 'Profile updated successfully.'
  } catch (error) {
    errorMessage.value = getApiMessage(error, 'Could not update profile. Please try again.')
  }
}

async function handleClearAvatar() {
  if (isPending.value) return

  errorMessage.value = ''
  successMessage.value = ''

  try {
    await deleteAvatarMutation.mutateAsync()
    clearSelectedFile()
    successMessage.value = 'Avatar removed.'
  } catch (error) {
    errorMessage.value = getApiMessage(error, 'Could not remove avatar. Please try again.')
  }
}
</script>

<template>
  <main class="profile-page">
    <RouterLink class="back-link" :to="{ name: ROUTE_NAMES.home }">← Back to Sonora</RouterLink>

    <section class="profile-hero">
      <img v-if="avatarUrl" :src="avatarUrl" :alt="displayName" class="profile-avatar-img" />
      <div v-else class="profile-avatar">{{ initial }}</div>

      <div class="profile-details">
        <p class="eyebrow">YOUR PROFILE</p>
        <h1>{{ displayName }}</h1>
        <p class="profile-email">{{ session.user?.email }}</p>
      </div>

      <RouterLink class="settings-link" :to="{ name: ROUTE_NAMES.settings }">
        <IconSettings :size="15" />
        Settings
      </RouterLink>
    </section>

    <section class="profile-card">
      <p class="eyebrow">EDIT PROFILE</p>

      <form class="profile-form" @submit.prevent="handleSaveProfile">
        <label class="field">
          <span>Display name</span>
          <input
            v-model="nameInput"
            type="text"
            maxlength="50"
            placeholder="Your name"
            :disabled="isPending"
          />
        </label>

        <div class="field">
          <span>Profile photo</span>

          <div class="avatar-upload">
            <img
              v-if="previewUrl || avatarUrl"
              :src="previewUrl || avatarUrl || undefined"
              alt="Avatar preview"
              class="avatar-preview"
            />
            <div v-else class="avatar-placeholder">
              {{ initial }}
            </div>

            <input
              ref="fileInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              :disabled="isPending"
              @change="handleFileSelect"
            />

            <button
              v-if="selectedFile"
              type="button"
              class="btn-secondary"
              :disabled="isPending"
              @click="clearSelectedFile"
            >
              Cancel selection
            </button>
          </div>
        </div>

        <label class="field">
          <span>Email</span>
          <input :value="session.user?.email" type="email" disabled />
        </label>

        <p v-if="errorMessage" class="feedback error" role="alert">{{ errorMessage }}</p>
        <p v-if="successMessage" class="feedback success" role="status">{{ successMessage }}</p>

        <div class="actions">
          <button
            v-if="avatarUrl"
            type="button"
            class="btn-secondary"
            :disabled="isPending"
            @click="handleClearAvatar"
          >
            Clear avatar
          </button>

          <button type="submit" class="btn-primary" :disabled="isPending">
            {{ isPending ? 'Saving...' : 'Save changes' }}
          </button>
        </div>
      </form>
    </section>
  </main>
</template>

<style scoped>
.profile-page {
  color: var(--sonora-text);
  margin: 0 auto;
  max-width: 1100px;
  padding: 40px 5vw 90px;
  width: 100%;
}

.back-link {
  color: var(--sonora-muted);
  font-size: 11px;
  text-decoration: none;
}

.back-link:hover {
  color: var(--sonora-text);
}

.profile-hero {
  align-items: center;
  display: flex;
  gap: 22px;
  margin-top: 64px;
}

.profile-avatar,
.profile-avatar-img {
  border-radius: 50%;
  flex: 0 0 100px;
  height: 100px;
  width: 100px;
}

.profile-avatar {
  align-items: center;
  background: linear-gradient(135deg, #c87848, #6d3e40);
  display: flex;
  font-size: 25px;
  font-weight: 700;
  justify-content: center;
}

.profile-avatar-img {
  object-fit: cover;
}

.profile-details {
  min-width: 0;
}

.eyebrow {
  color: var(--sonora-accent);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  margin: 0;
}

h1 {
  font-size: clamp(32px, 5vw, 64px);
  letter-spacing: -0.08em;
  line-height: 0.95;
  margin: 12px 0 8px;
  overflow-wrap: anywhere;
}

.profile-email {
  color: var(--sonora-muted);
  font-size: 11px;
  margin: 0;
}

.settings-link {
  align-items: center;
  color: var(--sonora-muted);
  display: inline-flex;
  font-size: 11px;
  gap: 7px;
  margin-left: auto;
  text-decoration: none;
}

.settings-link:hover {
  color: var(--sonora-text);
}

.profile-card {
  border-bottom: 1px solid #2a2a31;
  border-top: 1px solid #2a2a31;
  margin-top: 48px;
  padding: 26px 0;
}

.profile-card > .eyebrow {
  margin-bottom: 20px;
}

.profile-form {
  display: grid;
  gap: 16px;
  max-width: 520px;
}

.field {
  display: grid;
  gap: 6px;
}

.field span {
  color: var(--sonora-muted);
  font-size: 11px;
}

.field input {
  background: #14141b;
  border: 1px solid #2e2e38;
  border-radius: 8px;
  color: var(--sonora-text);
  font: inherit;
  font-size: 13px;
  padding: 10px 12px;
}

.field input:disabled {
  color: var(--sonora-muted);
  opacity: 0.7;
}

.feedback {
  font-size: 12px;
  margin: 0;
}

.feedback.error {
  color: #ee8068;
}

.feedback.success {
  color: var(--sonora-accent);
}

.actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.btn-primary,
.btn-secondary {
  border-radius: 8px;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 9px 16px;
}

.btn-primary {
  background: var(--sonora-accent);
  border: 0;
  color: #12140e;
}

.btn-secondary {
  background: #25252d;
  border: 1px solid #35353d;
  color: var(--sonora-text);
}

.btn-primary:disabled,
.btn-secondary:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.avatar-upload {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.avatar-preview,
.avatar-placeholder {
  border-radius: 50%;
  height: 64px;
  width: 64px;
}

.avatar-preview {
  object-fit: cover;
}

.avatar-placeholder {
  align-items: center;
  background: linear-gradient(135deg, #c87848, #6d3e40);
  display: flex;
  font-size: 20px;
  font-weight: 700;
  justify-content: center;
}

.avatar-upload input {
  color: var(--sonora-muted);
  font: inherit;
  font-size: 12px;
  max-width: 100%;
}

@media (max-width: 640px) {
  .profile-page {
    padding: 24px 20px 60px;
  }

  .profile-hero {
    align-items: flex-start;
    flex-wrap: wrap;
    margin-top: 48px;
  }

  .profile-avatar,
  .profile-avatar-img {
    flex-basis: 72px;
    font-size: 20px;
    height: 72px;
    width: 72px;
  }

  .settings-link {
    margin-left: 0;
    width: 100%;
  }

  .profile-card {
    margin-top: 36px;
  }
}
</style>
