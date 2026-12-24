<script setup lang="ts">
import { computed } from 'vue'
import type { TrackSummary } from '@music-app/shared-types'
import { IconMusic } from '@tabler/icons-vue'
import { TrackRow } from '@/entities/track'
import { useUserSettingsQuery } from '@/entities/user'
import { useFavoriteStatusQuery } from '@/features/library'
import { usePlayerStore } from '@/features/player'
import { TrackMenu } from '@/widgets/track-menu'

const props = defineProps<{
  tracks: TrackSummary[]
  loading: boolean
  refreshing: boolean
  error: boolean
}>()

defineEmits<{
  retry: []
}>()

const playerStore = usePlayerStore()
const userSettingsQuery = useUserSettingsQuery()
const visibleTracks = computed(() =>
  userSettingsQuery.data.value?.hideExplicitTracks
    ? props.tracks.filter((track) => !track.explicit)
    : props.tracks,
)
const favoriteStatusQuery = useFavoriteStatusQuery(() =>
  visibleTracks.value.map((track) => track.providerId),
)
const favoriteStatus = computed(() => favoriteStatusQuery.data.value ?? {})

function handleTrackClick(track: TrackSummary) {
  playerStore.playTrack(track, { type: 'collection' })
}
</script>

<template>
  <section class="collection">
    <div class="collection-heading">
      <div>
        <p class="eyebrow">UPDATED EVERY WEEK</p>
        <h2>This week for you</h2>
      </div>
      <span v-if="visibleTracks.length">{{ visibleTracks.length }} songs</span>
    </div>

    <p v-if="loading || refreshing" class="message">Finding songs from your favorite artists…</p>
    <div v-else-if="error" class="message" role="alert">
      <p>Couldn't load your collection.</p>
      <button type="button" @click="$emit('retry')">Try again</button>
    </div>
    <p v-else-if="!visibleTracks.length" class="message">
      <IconMusic :size="20" />
      Your collection will appear here when it's ready.
    </p>

    <div v-else class="track-list">
      <TrackRow
        v-for="(track, index) in visibleTracks"
        :key="track.providerId"
        :track="track"
        :index="index"
        @play="handleTrackClick"
      >
        <template #actions>
          <TrackMenu :track="track" :is-liked="favoriteStatus[track.providerId]" />
        </template>
      </TrackRow>

      <p v-if="visibleTracks.length < 50" class="collection-note">
        Showing {{ visibleTracks.length }} of 50 available songs.
      </p>
    </div>
  </section>
</template>

<style scoped>
.collection-heading {
  align-items: end;
  border-bottom: 1px solid #292930;
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  padding-bottom: 16px;
}

.collection-heading h2 {
  font-size: 20px;
  margin: 0;
}

.collection-heading > span {
  color: var(--sonora-muted);
  font-size: 12px;
}

.message {
  align-items: center;
  color: var(--sonora-muted);
  display: flex;
  gap: 10px;
  justify-content: center;
  min-height: 180px;
  text-align: center;
}

.message button {
  background: none;
  border: 0;
  color: var(--sonora-accent);
  cursor: pointer;
}

.collection-note {
  color: var(--sonora-muted);
  font-size: 11px;
  margin: 14px 4px;
}
</style>
