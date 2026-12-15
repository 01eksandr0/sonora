import { useMutation, useQueryClient } from '@tanstack/vue-query'
import type { AddPlaylistTrackRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useAddPlaylistTrackMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ playlistId, data }: { playlistId: string; data: AddPlaylistTrackRequest }) =>
      api.playlists.addTrack(playlistId, data),
    onSuccess: (playlist) => {
      queryClient.setQueryData(queryKeys.playlists.detail(playlist.id), playlist)
      queryClient.invalidateQueries({ queryKey: queryKeys.playlists.root })
    },
  })
}
