import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useRemovePlaylistTrackMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ playlistId, trackId }: { playlistId: string; trackId: string }) =>
      api.playlists.removeTrack(playlistId, trackId),
    onSuccess: (playlist) => {
      queryClient.setQueryData(queryKeys.playlists.detail(playlist.id), playlist)
      queryClient.invalidateQueries({ queryKey: queryKeys.playlists.root })
    },
  })
}
