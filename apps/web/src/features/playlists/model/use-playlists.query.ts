import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function usePlaylistsQuery(trackId?: MaybeRefOrGetter<string | undefined>) {
  const resolvedTrackId = computed(() => toValue(trackId))

  return useQuery({
    queryKey: computed(() => queryKeys.playlists.all(resolvedTrackId.value)),
    queryFn: () =>
      api.playlists.getAll({
        limit: 50,
        offset: 0,
        ...(resolvedTrackId.value ? { trackId: resolvedTrackId.value } : {}),
      }),
  })
}
