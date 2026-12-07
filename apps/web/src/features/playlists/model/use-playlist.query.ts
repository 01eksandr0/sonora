import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function usePlaylistQuery(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => queryKeys.playlists.detail(id.value)),
    queryFn: () => api.playlists.getById(id.value),
    enabled: computed(() => id.value.length > 0),
  })
}
