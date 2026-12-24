export const queryKeys = {
  health: ['health'] as const,
  currentUser: ['current-user'] as const,
  users: {
    settings: ['users', 'settings'] as const,
  },
  onboarding: {
    preferences: ['onboarding', 'preferences'] as const,
  },
  catalog: {
    search: (query: string, limit: number, offset: number) =>
      ['catalog', 'search', query, limit, offset] as const,

    artist: (id: string) => ['catalog', 'artist', id] as const,

    album: (id: string) => ['catalog', 'album', id] as const,

    artistTopTracks: (id: string, limit: number, offset: number) =>
      ['catalog', 'artist', id, 'top-tracks', limit, offset] as const,

    artistAlbums: (id: string, limit: number, offset: number) =>
      ['catalog', 'artist', id, 'albums', limit, offset] as const,
  },
  playlists: {
    root: ['playlists'] as const,
    all: (trackId?: string) => ['playlists', 'list', trackId ?? 'all'] as const,
    detail: (id: string) => ['playlists', 'detail', id] as const,
  },
  library: {
    all: ['library'] as const,
    favoritesRoot: ['library', 'favorites'] as const,
    favorites: (limit: number, offset: number) =>
      ['library', 'favorites', 'list', limit, offset] as const,
    favoriteStatusRoot: ['library', 'favorite-status'] as const,
    favoriteStatus: (ids: string[]) =>
      ['library', 'favorite-status', [...ids].sort().join(',')] as const,

    favoriteArtists: (limit: number, offset: number) =>
      ['library', 'favorite-artists', 'list', limit, offset] as const,
    favoriteArtistStatus: (ids: string[]) =>
      ['library', 'favorite-artists', 'status', [...ids].sort().join(',')] as const,

    favoriteAlbums: (limit: number, offset: number) =>
      ['library', 'favorite-albums', 'list', limit, offset] as const,
    favoriteAlbumStatus: (ids: string[]) =>
      ['library', 'favorite-albums', 'status', [...ids].sort().join(',')] as const,
  },
  recommendations: {
    collection: ['recommendations', 'collection'] as const,
  },
} as const
