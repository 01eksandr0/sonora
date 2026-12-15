<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { IconPlayerPlayFilled } from '@tabler/icons-vue'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { usePlayerStore } from '@/features/player'
import { RecommendationSection } from '@/widgets/recommendation-section'

const playerStore = usePlayerStore()

const collection = useQuery({
  queryKey: queryKeys.recommendations.collection,
  queryFn: () => api.recommendations.getCollection(),
  retry: false,
  refetchInterval: (query) => {
    const data = query.state.data
    return data && 'status' in data && data.status === 'refreshing' ? data.retryAfter * 1000 : false
  },
})

const tracks = computed(() => {
  const data = collection.data.value
  return data && 'tracks' in data ? data.tracks : []
})

const isRefreshing = computed(() => {
  const data = collection.data.value
  return Boolean(data && 'status' in data && data.status === 'refreshing')
})

function playMix() {
  const firstTrack = tracks.value[0]
  if (!firstTrack) return
  playerStore.playTrack(firstTrack, { type: 'collection' })
}
</script>

<template>
  <main class="content-wrap">
    <section class="hero-card">
      <div class="hero-copy">
        <p class="eyebrow accent-text">Curated for you</p>
        <h1>Find your<br /><em>next favorite.</em></h1>
        <p class="hero-meta">A handpicked mix from the edges of your taste.</p>
        <button v-if="tracks.length" class="primary-button" type="button" @click="playMix">
          <IconPlayerPlayFilled :size="15" />
          Play mix
        </button>
      </div>

      <div class="hero-art" aria-hidden="true">
        <div class="hero-sun" />
        <div class="hero-ring hero-ring-one" />
        <div class="hero-ring hero-ring-two" />
        <span class="hero-word">SONORA<br /><i>VOL. 04</i></span>
      </div>
    </section>

    <div class="recent-block">
      <RecommendationSection
        :tracks="tracks"
        :loading="collection.isPending.value"
        :refreshing="isRefreshing"
        :error="collection.isError.value"
        @retry="collection.refetch()"
      />
    </div>
  </main>
</template>

<style scoped>
.hero-card {
  background: #1a2020;
  border-radius: 20px;
  display: flex;
  min-height: 300px;
  overflow: hidden;
  position: relative;
}

.hero-copy {
  padding: 48px;
  position: relative;
  z-index: 1;
}

.hero-copy h1 {
  font-size: clamp(40px, 5vw, 69px);
  letter-spacing: -0.075em;
  line-height: 0.91;
  margin: 17px 0 16px;
}

.hero-copy h1 em {
  color: var(--sonora-accent);
  font-style: normal;
}

.hero-meta {
  color: #a5aca0;
  font-size: 12px;
  margin: 0 0 23px;
}

.hero-art {
  background: #314a3a;
  margin-left: auto;
  overflow: hidden;
  position: relative;
  width: 47%;
}

.hero-art::before {
  background: #d8f35b;
  border-radius: 50%;
  content: '';
  height: 215px;
  left: 35%;
  opacity: 0.8;
  position: absolute;
  top: 35px;
  width: 215px;
}

.hero-sun {
  background: #ee7754;
  border-radius: 50%;
  height: 155px;
  left: 46%;
  position: absolute;
  top: 67px;
  width: 155px;
  z-index: 1;
}

.hero-ring {
  border: 1px solid rgba(242, 241, 237, 0.45);
  border-radius: 50%;
  height: 280px;
  left: 21%;
  position: absolute;
  top: 1px;
  width: 280px;
  z-index: 2;
}

.hero-ring-two {
  height: 365px;
  left: 5%;
  top: -42px;
  width: 365px;
}

.hero-word {
  bottom: 31px;
  color: #f3f3e9;
  font-size: 16px;
  font-weight: 700;
  left: 38px;
  letter-spacing: 0.18em;
  line-height: 1.1;
  position: absolute;
  z-index: 3;
}

.hero-word i {
  color: var(--sonora-accent);
  font-size: 8px;
  font-style: normal;
  letter-spacing: 0.25em;
}

@media (max-width: 640px) {
  .hero-card {
    height: 360px;
  }

  .hero-copy {
    padding: 30px 26px;
  }

  .hero-art {
    bottom: 0;
    height: 180px;
    left: 0;
    position: absolute;
    width: 100%;
  }

  .hero-art::before {
    height: 150px;
    left: 49%;
    top: 18px;
    width: 150px;
  }

  .hero-sun {
    height: 105px;
    left: 53%;
    top: 40px;
    width: 105px;
  }

  .hero-ring {
    height: 200px;
    left: 25%;
    top: -15px;
    width: 200px;
  }

  .hero-ring-two {
    height: 260px;
    left: 7%;
    top: -45px;
    width: 260px;
  }

  .hero-word {
    bottom: 19px;
    left: 26px;
  }
}
</style>
