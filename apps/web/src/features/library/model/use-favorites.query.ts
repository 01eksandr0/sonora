import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useFavoritesQuery(limit = 50, offset = 0) {
  return useQuery({
    queryKey: queryKeys.library.favorites(limit, offset),
    queryFn: () => api.library.getFavorites({ limit, offset }),
  })
}

export function useInfiniteFavoritesQuery(limit = 50) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.library.favoritesRoot, 'infinite', limit] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.library.getFavorites({ limit, offset: pageParam }),
    getNextPageParam: (lastPage) =>
      lastPage.pagination.hasNext
        ? lastPage.pagination.offset + lastPage.pagination.limit
        : undefined,
  })
}

export function useFavoriteStatusQuery(trackIds: MaybeRefOrGetter<string[]>) {
  const uniqueIds = computed(() => {
    const ids = toValue(trackIds).filter(Boolean)
    return Array.from(new Set(ids))
  })

  return useQuery({
    queryKey: computed(() => queryKeys.library.favoriteStatus(uniqueIds.value)),
    queryFn: () => api.library.getFavoriteStatus(uniqueIds.value),
    enabled: computed(() => uniqueIds.value.length > 0),
  })
}

export function useFavoriteArtistsQuery(limit = 50, offset = 0) {
  return useQuery({
    queryKey: queryKeys.library.favoriteArtists(limit, offset),
    queryFn: () => api.library.getFavoriteArtists({ limit, offset }),
  })
}

export function useFavoriteAlbumsQuery(limit = 50, offset = 0) {
  return useQuery({
    queryKey: queryKeys.library.favoriteAlbums(limit, offset),
    queryFn: () => api.library.getFavoriteAlbums({ limit, offset }),
  })
}

export function useFavoriteArtistStatusQuery(artistIds: MaybeRefOrGetter<string[]>) {
  const uniqueIds = computed(() => Array.from(new Set(toValue(artistIds).filter(Boolean))))

  return useQuery({
    queryKey: computed(() => queryKeys.library.favoriteArtistStatus(uniqueIds.value)),
    queryFn: () => api.library.getFavoriteArtistStatus(uniqueIds.value),
    enabled: computed(() => uniqueIds.value.length > 0),
  })
}

export function useFavoriteAlbumStatusQuery(albumIds: MaybeRefOrGetter<string[]>) {
  const uniqueIds = computed(() => Array.from(new Set(toValue(albumIds).filter(Boolean))))

  return useQuery({
    queryKey: computed(() => queryKeys.library.favoriteAlbumStatus(uniqueIds.value)),
    queryFn: () => api.library.getFavoriteAlbumStatus(uniqueIds.value),
    enabled: computed(() => uniqueIds.value.length > 0),
  })
}

export function useToggleFavoriteMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ trackId, isCurrentlyLiked }: { trackId: string; isCurrentlyLiked: boolean }) =>
      isCurrentlyLiked
        ? api.library.removeFavoriteTrack(trackId)
        : api.library.addFavoriteTrack(trackId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.library.all })
    },
  })
}

export function useToggleFavoriteArtistMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      artistId,
      isCurrentlyLiked,
    }: {
      artistId: string
      isCurrentlyLiked: boolean
    }) =>
      isCurrentlyLiked
        ? api.library.removeFavoriteArtist(artistId)
        : api.library.addFavoriteArtist(artistId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.library.all })
    },
  })
}

export function useToggleFavoriteAlbumMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ albumId, isCurrentlyLiked }: { albumId: string; isCurrentlyLiked: boolean }) =>
      isCurrentlyLiked
        ? api.library.removeFavoriteAlbum(albumId)
        : api.library.addFavoriteAlbum(albumId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.library.all })
    },
  })
}
