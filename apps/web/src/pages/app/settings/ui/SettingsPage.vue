<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { ApiError } from '@music-app/api-client'
import type { UpdateUserSettingsRequest } from '@music-app/shared-types'
import {
  IconChevronRight,
  IconLogout,
  IconMusic,
  IconPlayerPlay,
  IconShieldLock,
  IconTrash,
  IconUser,
} from '@tabler/icons-vue'
import { ROUTE_NAMES } from '@/app/router/routes'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { useUserSettingsQuery } from '@/entities/user'
import { useLogoutAllMutation, useLogoutMutation, useSessionStore } from '@/features/auth'
import {
  useChangePasswordMutation,
  useClearHistoryMutation,
  useDeleteAccountMutation,
} from '@/features/account'
import { usePlayerStore } from '@/features/player'
import { useUpdateSettingsMutation } from '@/features/settings'

const session = useSessionStore()
const playerStore = usePlayerStore()

const userSettingsQuery = useUserSettingsQuery()
const updateSettingsMutation = useUpdateSettingsMutation()
const changePasswordMutation = useChangePasswordMutation()
const clearHistoryMutation = useClearHistoryMutation()
const logoutMutation = useLogoutMutation()
const logoutAllMutation = useLogoutAllMutation()
const deleteAccountMutation = useDeleteAccountMutation()

const preferencesQuery = useQuery({
  queryKey: queryKeys.onboarding.preferences,
  queryFn: () => api.onboarding.getPreferences(),
})

const settings = computed(() => userSettingsQuery.data.value)

const settingsLoadError = computed(() =>
  userSettingsQuery.isError.value ? 'Could not load your settings. Please try again.' : '',
)

const preferencesSummary = computed(() => {
  const prefs = preferencesQuery.data.value
  if (!prefs) return 'Chosen during onboarding'
  const parts: string[] = []
  if (prefs.genres.length) parts.push(`${prefs.genres.length} genres`)
  if (prefs.artists.length) parts.push(`${prefs.artists.length} artists`)
  if (prefs.moods.length) parts.push(`${prefs.moods.length} moods`)
  return parts.length ? parts.join(' · ') : 'No preferences selected yet'
})

// Change password form state
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordError = ref('')
const passwordSuccess = ref('')

// Feedback for settings & history
const settingsError = ref('')
const historyMessage = ref('')
const historyError = ref('')
const sessionError = ref('')

// Confirmation dialogs
const isClearHistoryDialogOpen = ref(false)
const isLogoutAllDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const deletePassword = ref('')
const deleteError = ref('')

function getApiMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.body && typeof error.body === 'object') {
    const message = (error.body as { message?: unknown }).message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0]
  }
  return fallback
}

async function handleToggleSetting(key: keyof UpdateUserSettingsRequest, value: boolean) {
  if (updateSettingsMutation.isPending.value || userSettingsQuery.isError.value) return
  settingsError.value = ''

  try {
    await updateSettingsMutation.mutateAsync({ [key]: value })
  } catch (error) {
    settingsError.value = getApiMessage(error, 'Could not update setting. Please try again.')
  }
}

async function handleChangePassword() {
  if (changePasswordMutation.isPending.value) return

  passwordError.value = ''
  passwordSuccess.value = ''

  if (!currentPassword.value) {
    passwordError.value = 'Enter your current password.'
    return
  }

  if (newPassword.value.length < 8 || newPassword.value.length > 100) {
    passwordError.value = 'New password must be between 8 and 100 characters.'
    return
  }

  if (newPassword.value === currentPassword.value) {
    passwordError.value = 'New password must be different from current password.'
    return
  }

  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = 'Passwords do not match.'
    return
  }

  try {
    await changePasswordMutation.mutateAsync({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
    })
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    passwordSuccess.value = 'Password changed. Other devices have been signed out.'
  } catch (error) {
    passwordError.value = getApiMessage(error, 'Could not change password. Please try again.')
  }
}

async function handleClearHistory() {
  if (clearHistoryMutation.isPending.value) return

  historyError.value = ''
  historyMessage.value = ''

  try {
    await clearHistoryMutation.mutateAsync()
    isClearHistoryDialogOpen.value = false
    historyMessage.value = 'Listening history cleared.'
  } catch (error) {
    historyError.value = getApiMessage(error, 'Could not clear history. Please try again.')
  }
}

async function handleLogout() {
  if (logoutMutation.isPending.value) return
  playerStore.reset()
  await logoutMutation.mutateAsync()
}

async function handleLogoutAll() {
  if (logoutAllMutation.isPending.value) return
  sessionError.value = ''

  try {
    await logoutAllMutation.mutateAsync()
    playerStore.reset()
    isLogoutAllDialogOpen.value = false
  } catch (error) {
    sessionError.value = getApiMessage(error, 'Could not sign out from all devices.')
  }
}

function openDeleteDialog() {
  deletePassword.value = ''
  deleteError.value = ''
  isDeleteDialogOpen.value = true
}

async function handleDeleteAccount() {
  if (deleteAccountMutation.isPending.value) return
  deleteError.value = ''

  if (!deletePassword.value) {
    deleteError.value = 'Enter your password to confirm account deletion.'
    return
  }

  try {
    await deleteAccountMutation.mutateAsync({ password: deletePassword.value })
    playerStore.reset()
    isDeleteDialogOpen.value = false
  } catch (error) {
    deleteError.value = getApiMessage(error, 'Could not delete account. Check your password.')
  }
}
</script>

<template>
  <main class="settings-page">
    <p class="eyebrow">ACCOUNT</p>
    <h1>Settings</h1>

    <div class="settings-layout">
      <nav class="settings-nav" aria-label="Settings sections">
        <a class="active" href="#account">Account</a>
        <a href="#music-preferences">Music preferences</a>
        <a href="#privacy">Privacy</a>
        <a href="#playback">Playback</a>
        <a href="#sessions">Sessions</a>
        <a href="#danger-zone">Danger zone</a>
      </nav>

      <div class="settings-list">
        <!-- Account -->
        <section id="account" class="settings-block">
          <div class="settings-row">
            <span class="settings-icon"><IconUser :size="18" /></span>
            <div>
              <strong>Account</strong>
              <span>{{ session.user?.email }}</span>
            </div>
            <RouterLink :to="{ name: ROUTE_NAMES.profile }">
              Profile <IconChevronRight :size="15" />
            </RouterLink>
          </div>

          <form class="password-form" @submit.prevent="handleChangePassword">
            <p class="subsection-title">Change password</p>
            <div class="password-grid">
              <label class="field">
                <span>Current password</span>
                <input
                  v-model="currentPassword"
                  type="password"
                  autocomplete="current-password"
                  :disabled="changePasswordMutation.isPending.value"
                />
              </label>

              <label class="field">
                <span>New password</span>
                <input
                  v-model="newPassword"
                  type="password"
                  autocomplete="new-password"
                  :disabled="changePasswordMutation.isPending.value"
                />
              </label>

              <label class="field">
                <span>Confirm new password</span>
                <input
                  v-model="confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  :disabled="changePasswordMutation.isPending.value"
                />
              </label>
            </div>

            <p v-if="passwordError" class="feedback error" role="alert">{{ passwordError }}</p>
            <p v-if="passwordSuccess" class="feedback success" role="status">
              {{ passwordSuccess }}
            </p>

            <div>
              <button
                type="submit"
                class="btn-primary"
                :disabled="changePasswordMutation.isPending.value"
              >
                {{ changePasswordMutation.isPending.value ? 'Updating...' : 'Update password' }}
              </button>
            </div>
          </form>
        </section>

        <!-- Music preferences -->
        <section id="music-preferences" class="settings-block">
          <div class="settings-row">
            <span class="settings-icon"><IconMusic :size="18" /></span>
            <div>
              <strong>Music preferences</strong>
              <span>{{ preferencesSummary }}</span>
            </div>
            <RouterLink :to="{ name: ROUTE_NAMES.onboarding, query: { mode: 'edit' } }">
              Edit <IconChevronRight :size="15" />
            </RouterLink>
          </div>

          <div v-if="preferencesQuery.data.value" class="prefs-tags">
            <span
              v-for="item in [
                ...preferencesQuery.data.value.genres,
                ...preferencesQuery.data.value.artists,
                ...preferencesQuery.data.value.moods,
              ]"
              :key="item"
              class="pref-chip"
            >
              {{ item }}
            </span>
          </div>
        </section>

        <!-- Privacy -->
        <section id="privacy" class="settings-block">
          <div class="settings-row">
            <span class="settings-icon"><IconShieldLock :size="18" /></span>
            <div>
              <strong>Privacy</strong>
              <span>Control default visibility and listening history</span>
            </div>
          </div>

          <label class="toggle-row">
            <div>
              <strong>Make new playlists public by default</strong>
              <span>Does not change existing playlists</span>
            </div>
            <input
              type="checkbox"
              :checked="settings?.defaultPlaylistIsPublic ?? false"
              :disabled="
                userSettingsQuery.isPending.value ||
                userSettingsQuery.isError.value ||
                updateSettingsMutation.isPending.value
              "
              @change="
                handleToggleSetting(
                  'defaultPlaylistIsPublic',
                  ($event.target as HTMLInputElement).checked,
                )
              "
            />
          </label>

          <div class="action-row">
            <div>
              <strong>Clear listening history</strong>
              <span
                >Removes history used for recommendations. Likes and playlists stay intact.</span
              >
            </div>
            <button
              type="button"
              class="btn-secondary"
              :disabled="clearHistoryMutation.isPending.value"
              @click="
                () => {
                  historyError = ''
                  historyMessage = ''
                  isClearHistoryDialogOpen = true
                }
              "
            >
              Clear history
            </button>
          </div>

          <p v-if="historyMessage" class="feedback success" role="status">{{ historyMessage }}</p>
          <p v-if="historyError" class="feedback error" role="alert">{{ historyError }}</p>
        </section>

        <!-- Playback -->
        <section id="playback" class="settings-block">
          <div class="settings-row">
            <span class="settings-icon"><IconPlayerPlay :size="18" /></span>
            <div>
              <strong>Playback</strong>
              <span>Adjust queue behavior and content filters</span>
            </div>
          </div>

          <label class="toggle-row">
            <div>
              <strong>Autoplay similar tracks</strong>
              <span>Keep music playing with related tracks and charts</span>
            </div>
            <input
              type="checkbox"
              :checked="settings?.autoplaySimilarTracks ?? true"
              :disabled="
                userSettingsQuery.isPending.value ||
                userSettingsQuery.isError.value ||
                updateSettingsMutation.isPending.value
              "
              @change="
                handleToggleSetting(
                  'autoplaySimilarTracks',
                  ($event.target as HTMLInputElement).checked,
                )
              "
            />
          </label>

          <label class="toggle-row">
            <div>
              <strong>Hide explicit tracks</strong>
              <span>Filter explicit tracks from lists, recommendations, and playback</span>
            </div>
            <input
              type="checkbox"
              :checked="settings?.hideExplicitTracks ?? false"
              :disabled="
                userSettingsQuery.isPending.value ||
                userSettingsQuery.isError.value ||
                updateSettingsMutation.isPending.value
              "
              @change="
                handleToggleSetting(
                  'hideExplicitTracks',
                  ($event.target as HTMLInputElement).checked,
                )
              "
            />
          </label>
          <p v-if="settingsLoadError" class="feedback error" role="alert">
            {{ settingsLoadError }}
            <button type="button" class="btn-secondary" @click="userSettingsQuery.refetch()">
              Retry
            </button>
          </p>
          <p v-if="settingsError" class="feedback error" role="alert">{{ settingsError }}</p>
        </section>

        <!-- Sessions -->
        <section id="sessions" class="settings-block">
          <div class="settings-row">
            <span class="settings-icon"><IconLogout :size="18" /></span>
            <div>
              <strong>Sessions</strong>
              <span>Sign out on this device or revoke every active session</span>
            </div>
          </div>

          <div class="action-buttons">
            <button
              type="button"
              class="btn-secondary"
              :disabled="logoutMutation.isPending.value"
              @click="handleLogout"
            >
              {{ logoutMutation.isPending.value ? 'Signing out...' : 'Log out' }}
            </button>

            <button
              type="button"
              class="btn-secondary"
              :disabled="logoutAllMutation.isPending.value"
              @click="
                () => {
                  sessionError = ''
                  isLogoutAllDialogOpen = true
                }
              "
            >
              Log out from all devices
            </button>
          </div>

          <p v-if="sessionError" class="feedback error" role="alert">{{ sessionError }}</p>
        </section>

        <!-- Danger zone -->
        <section id="danger-zone" class="settings-block danger-block">
          <div class="settings-row">
            <span class="settings-icon danger-icon"><IconTrash :size="18" /></span>
            <div>
              <strong>Danger zone</strong>
              <span>Permanently delete your account and all associated data</span>
            </div>
            <button type="button" class="btn-danger" @click="openDeleteDialog">
              Delete account
            </button>
          </div>
        </section>
      </div>
    </div>

    <!-- Clear history dialog -->
    <Teleport to="body">
      <div
        v-if="isClearHistoryDialogOpen"
        class="dialog-overlay"
        @click.self="isClearHistoryDialogOpen = false"
      >
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="clear-hist-title">
          <h2 id="clear-hist-title">Clear listening history?</h2>
          <p>
            This removes your listening history and refreshes future recommendations. Your likes,
            favorites, and playlists will not be deleted.
          </p>
          <p v-if="historyError" class="feedback error" role="alert">{{ historyError }}</p>
          <div class="dialog-actions">
            <button
              type="button"
              class="btn-secondary"
              :disabled="clearHistoryMutation.isPending.value"
              @click="isClearHistoryDialogOpen = false"
            >
              Cancel
            </button>
            <button
              type="button"
              class="btn-primary"
              :disabled="clearHistoryMutation.isPending.value"
              @click="handleClearHistory"
            >
              {{ clearHistoryMutation.isPending.value ? 'Clearing...' : 'Clear history' }}
            </button>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- Logout all dialog -->
    <Teleport to="body">
      <div
        v-if="isLogoutAllDialogOpen"
        class="dialog-overlay"
        @click.self="isLogoutAllDialogOpen = false"
      >
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="logout-all-title">
          <h2 id="logout-all-title">Log out from all devices?</h2>
          <p>All active sessions, including this browser, will be signed out immediately.</p>
          <p v-if="sessionError" class="feedback error" role="alert">{{ sessionError }}</p>
          <div class="dialog-actions">
            <button
              type="button"
              class="btn-secondary"
              :disabled="logoutAllMutation.isPending.value"
              @click="isLogoutAllDialogOpen = false"
            >
              Cancel
            </button>
            <button
              type="button"
              class="btn-primary"
              :disabled="logoutAllMutation.isPending.value"
              @click="handleLogoutAll"
            >
              {{ logoutAllMutation.isPending.value ? 'Signing out...' : 'Log out all' }}
            </button>
          </div>
        </section>
      </div>
    </Teleport>

    <!-- Delete account dialog -->
    <Teleport to="body">
      <div
        v-if="isDeleteDialogOpen"
        class="dialog-overlay"
        @click.self="isDeleteDialogOpen = false"
      >
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-acc-title">
          <h2 id="delete-acc-title">Delete account permanently?</h2>
          <p>
            This action cannot be undone. Your profile, playlists, favorites, history, and settings
            will be permanently deleted.
          </p>

          <form class="dialog-form" @submit.prevent="handleDeleteAccount">
            <label class="field">
              <span>Enter your password to confirm</span>
              <input
                v-model="deletePassword"
                type="password"
                autocomplete="current-password"
                :disabled="deleteAccountMutation.isPending.value"
              />
            </label>

            <p v-if="deleteError" class="feedback error" role="alert">{{ deleteError }}</p>

            <div class="dialog-actions">
              <button
                type="button"
                class="btn-secondary"
                :disabled="deleteAccountMutation.isPending.value"
                @click="isDeleteDialogOpen = false"
              >
                Cancel
              </button>
              <button
                type="submit"
                class="btn-danger"
                :disabled="deleteAccountMutation.isPending.value"
              >
                {{ deleteAccountMutation.isPending.value ? 'Deleting...' : 'Delete account' }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
.settings-page {
  color: var(--sonora-text);
  margin: 0 auto;
  max-width: 1000px;
  padding: 44px 5vw 90px;
  width: 100%;
}

.eyebrow {
  color: var(--sonora-accent);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  margin: 0;
}

h1 {
  font-size: clamp(42px, 6vw, 75px);
  letter-spacing: -0.08em;
  line-height: 0.9;
  margin: 14px 0 8px;
}

.settings-layout {
  display: grid;
  gap: 64px;
  grid-template-columns: 180px 1fr;
  margin-top: 60px;
}

.settings-nav {
  align-content: start;
  display: grid;
  gap: 20px;
  position: sticky;
  top: 24px;
}

.settings-nav a {
  color: var(--sonora-muted);
  font-size: 12px;
  text-decoration: none;
}

.settings-nav a:hover,
.settings-nav .active {
  color: var(--sonora-accent);
}

.settings-list {
  border-top: 1px solid #292930;
}

.settings-block {
  border-bottom: 1px solid #292930;
  padding: 18px 0 22px;
}

.settings-row {
  align-items: center;
  display: flex;
  gap: 14px;
}

.settings-icon {
  align-items: center;
  background: #1c1c23;
  border-radius: 8px;
  color: var(--sonora-accent);
  display: flex;
  flex: 0 0 34px;
  height: 34px;
  justify-content: center;
}

.danger-icon {
  color: #ee8068;
}

.settings-row strong,
.settings-row div span,
.toggle-row strong,
.toggle-row span,
.action-row strong,
.action-row span {
  display: block;
}

.settings-row strong,
.toggle-row strong,
.action-row strong {
  font-size: 12px;
}

.settings-row div span,
.toggle-row span,
.action-row span {
  color: var(--sonora-muted);
  font-size: 10px;
  margin-top: 4px;
}

.settings-row a {
  align-items: center;
  color: var(--sonora-muted);
  display: flex;
  font-size: 10px;
  gap: 5px;
  margin-left: auto;
  text-decoration: none;
}

.settings-row a:hover {
  color: var(--sonora-text);
}

.settings-row > button {
  margin-left: auto;
}

.password-form {
  display: grid;
  gap: 12px;
  margin: 18px 0 0 48px;
}

.subsection-title {
  color: var(--sonora-muted);
  font-size: 11px;
  font-weight: 600;
  margin: 0;
}

.password-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.field {
  display: grid;
  gap: 5px;
}

.field span {
  color: var(--sonora-muted);
  font-size: 10px;
}

.field input {
  background: #14141b;
  border: 1px solid #2e2e38;
  border-radius: 8px;
  color: var(--sonora-text);
  font: inherit;
  font-size: 12px;
  padding: 9px 10px;
}

.prefs-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 14px 0 0 48px;
}

.pref-chip {
  background: #1a1a22;
  border: 1px solid #2c2c36;
  border-radius: 999px;
  color: var(--sonora-muted);
  font-size: 10px;
  padding: 4px 10px;
}

.toggle-row,
.action-row {
  align-items: center;
  display: flex;
  gap: 16px;
  justify-content: space-between;
  margin: 16px 0 0 48px;
}

.toggle-row {
  cursor: pointer;
}

.toggle-row input[type='checkbox'] {
  accent-color: var(--sonora-accent);
  height: 16px;
  width: 16px;
}

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 16px 0 0 48px;
}

.feedback {
  font-size: 11px;
  margin: 10px 0 0 48px;
}

.password-form .feedback,
.dialog .feedback {
  margin: 0;
}

.feedback.error {
  color: #ee8068;
}

.feedback.success {
  color: var(--sonora-accent);
}

.btn-primary,
.btn-secondary,
.btn-danger {
  border-radius: 8px;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 8px 14px;
  white-space: nowrap;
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

.btn-danger {
  background: #441f1c;
  border: 1px solid #7d362d;
  color: #ff9c8a;
}

.btn-primary:disabled,
.btn-secondary:disabled,
.btn-danger:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.dialog-overlay {
  align-items: center;
  background: rgb(0 0 0 / 72%);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 20px;
  position: fixed;
  z-index: 80;
}

.dialog {
  background: var(--sonora-surface, #17171e);
  border: 1px solid #2b2b32;
  border-radius: 14px;
  color: var(--sonora-text);
  display: grid;
  gap: 14px;
  padding: 22px;
  width: min(420px, 92vw);
}

.dialog h2 {
  font-size: 17px;
  margin: 0;
}

.dialog p {
  color: var(--sonora-muted);
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
}

.dialog-form {
  display: grid;
  gap: 12px;
}

.dialog-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

@media (max-width: 720px) {
  .password-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .settings-page {
    padding: 24px 20px 60px;
  }

  .settings-layout {
    display: block;
    margin-top: 40px;
  }

  .settings-nav {
    display: flex;
    gap: 17px;
    margin-bottom: 35px;
    overflow-x: auto;
    position: static;
  }

  .settings-nav a {
    white-space: nowrap;
  }

  .password-form,
  .prefs-tags,
  .toggle-row,
  .action-row,
  .action-buttons,
  .feedback {
    margin-left: 0;
  }

  .action-row {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
