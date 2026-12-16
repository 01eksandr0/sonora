import { useMutation, useQueryClient } from '@tanstack/vue-query'
import type { UpdatePlaylistRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useUpdatePlaylistMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdatePlaylistRequest }) =>
      api.playlists.update(id, data),
    onSuccess: (playlist) => {
      queryClient.setQueryData(queryKeys.playlists.detail(playlist.id), playlist)
      queryClient.invalidateQueries({ queryKey: queryKeys.playlists.root })
    },
  })
}
