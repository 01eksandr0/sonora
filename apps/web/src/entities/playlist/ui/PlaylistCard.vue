<script setup lang="ts">
import type { PlaylistSummary } from '@music-app/shared-types'
import { RouterLink } from 'vue-router'
import { IconLock, IconMusic, IconWorld } from '@tabler/icons-vue'

defineProps<{
  playlist: PlaylistSummary
}>()
</script>

<template>
  <RouterLink :to="{ name: 'playlist', params: { id: playlist.id } }" class="playlist-card">
    <img
      v-if="playlist.cover?.medium || playlist.cover?.large"
      :src="playlist.cover.medium || playlist.cover.large || ''"
      :alt="`${playlist.title} cover`"
      class="playlist-cover"
    />
    <div v-else class="playlist-cover playlist-cover-empty">
      <IconMusic :size="36" />
    </div>

    <strong>{{ playlist.title }}</strong>

    <div class="playlist-meta">
      <span>{{ playlist.tracksCount }} {{ playlist.tracksCount === 1 ? 'track' : 'tracks' }}</span>
      <span class="visibility-badge">
        <IconWorld v-if="playlist.isPublic" :size="12" />
        <IconLock v-else :size="12" />
        {{ playlist.isPublic ? 'Public' : 'Private' }}
      </span>
    </div>
  </RouterLink>
</template>

<style scoped>
.playlist-card {
  color: inherit;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  text-decoration: none;
}

.playlist-cover {
  aspect-ratio: 1;
  border-radius: 18px;
  object-fit: cover;
  width: 100%;
}

.playlist-cover-empty {
  align-items: center;
  background: var(--sonora-card);
  color: var(--sonora-accent);
  display: flex;
  justify-content: center;
}

.playlist-card strong {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.playlist-card:hover strong {
  color: var(--sonora-accent);
}

.playlist-meta {
  align-items: center;
  color: var(--sonora-muted);
  display: flex;
  font-size: 12px;
  gap: 8px;
  justify-content: space-between;
}

.visibility-badge {
  align-items: center;
  display: inline-flex;
  gap: 4px;
}
</style>
