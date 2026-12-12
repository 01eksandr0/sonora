import { useMutation, useQueryClient } from '@tanstack/vue-query'
import type { CreatePlaylistRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useCreatePlaylistMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreatePlaylistRequest) => api.playlists.create(data),
    onSuccess: (playlist) => {
      queryClient.setQueryData(queryKeys.playlists.detail(playlist.id), playlist)
      queryClient.invalidateQueries({ queryKey: queryKeys.playlists.root })
    },
  })
}
