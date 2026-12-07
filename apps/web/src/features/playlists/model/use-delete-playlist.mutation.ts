import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useDeletePlaylistMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => api.playlists.delete(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.playlists.detail(id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.playlists.root })
    },
  })
}
