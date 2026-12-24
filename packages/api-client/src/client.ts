import type {
  AddPlaylistTrackRequest,
  CreatePlaylistRequest,
  PlaylistDetails,
  PlaylistSummary,
  ReorderPlaylistTracksRequest,
  UpdatePlaylistRequest,
  AuthResponse,
  ChangePasswordRequest,
  CompleteOnboardingRequest,
  DeleteAccountRequest,
  LoginRequest,
  OnboardingOptionsResponse,
  OnboardingPreferencesResponse,
  RegisterRequest,
  UpdateProfileRequest,
  RecommendationCollectionResponse,
  FavoriteAlbumSummary,
  FavoriteArtistSummary,
  FavoriteStatusResponse,
  FavoriteTrackSummary,
  PlayerEventRequest,
  PlayerEventResponse,
  PlayerState,
  PlayTrackRequest,
  SeekTrackRequest,
  UserWithProfile,
  AlbumDetails,
  AlbumSummary,
  ArtistDetails,
  ChartResult,
  Genre,
  Paginated,
  SearchResult,
  TrackDetails,
  TrackSummary,
  UserSettings,
  UpdateUserSettingsRequest,
} from '@music-app/shared-types'
import { ApiError, HttpClient, type HttpClientOptions } from './http.js'

export interface HealthResponse {
  status: 'ok' | 'error'
  checks: Record<string, 'up' | 'down'>
  timestamp: string
}

/**
 * Typed API client. Domain namespaces are added as their backend modules appear.
 */
export function createApiClient(options: HttpClientOptions) {
  const http = new HttpClient(options)

  return {
    http,
    health: {
      check: () => http.get<HealthResponse>('/health'),
    },
    auth: {
      register: (body: RegisterRequest) => http.post<AuthResponse>('/auth/register', { body }),
      login: (body: LoginRequest) => http.post<AuthResponse>('/auth/login', { body }),
      logout: () => http.post<{ success: boolean }>('/auth/logout'),
      logoutAll: () => http.post<{ success: boolean }>('/auth/logout-all'),
      changePassword: (body: ChangePasswordRequest) =>
        http.patch<{ success: boolean }>('/auth/password', { body }),
      refresh: () => http.post<AuthResponse>('/auth/refresh'),
      me: () => http.get<UserWithProfile>('/auth/me'),
    },
    users: {
      updateProfile: (body: UpdateProfileRequest) =>
        http.patch<UserWithProfile>('/users/profile', { body }),

      uploadAvatar: (file: File) => {
        const formData = new FormData()
        formData.append('file', file)

        return http.post<UserWithProfile>('/users/profile/avatar', {
          body: formData,
        })
      },

      deleteAvatar: () => http.delete<UserWithProfile>('/users/profile/avatar'),

      getSettings: () => http.get<UserSettings>('/users/settings'),
      updateSettings: (body: UpdateUserSettingsRequest) =>
        http.patch<UserSettings>('/users/settings', { body }),
      deleteMe: (body: DeleteAccountRequest) =>
        http.delete<{ success: boolean }>('/users/me', { body }),
    },
    onboarding: {
      getOptions: () => http.get<OnboardingOptionsResponse>('/onboarding/options'),
      getPreferences: () => http.get<OnboardingPreferencesResponse>('/onboarding/preferences'),
      complete: (body: CompleteOnboardingRequest) =>
        http.post<{ success: boolean }>('/onboarding', { body }),
    },
    history: {
      clear: () => http.delete<{ success: boolean }>('/history'),
    },
    catalog: {
      search: (params: { q: string; limit?: number; offset?: number }) =>
        http.get<SearchResult>('/catalog/search', { query: params }),
      getTrack: (id: string) => http.get<TrackDetails>(`/catalog/tracks/${encodeURIComponent(id)}`),
      getAlbum: (id: string) => http.get<AlbumDetails>(`/catalog/albums/${encodeURIComponent(id)}`),
      getArtist: (id: string) =>
        http.get<ArtistDetails>(`/catalog/artists/${encodeURIComponent(id)}`),
      getArtistTopTracks: (id: string, params?: { limit?: number; offset?: number }) =>
        http.get<Paginated<TrackSummary>>(`/catalog/artists/${encodeURIComponent(id)}/top-tracks`, {
          query: params,
        }),
      getArtistAlbums: (id: string, params?: { limit?: number; offset?: number }) =>
        http.get<Paginated<AlbumSummary>>(`/catalog/artists/${encodeURIComponent(id)}/albums`, {
          query: params,
        }),
      getGenres: () => http.get<Genre[]>('/catalog/genres'),
      getCharts: () => http.get<ChartResult>('/catalog/charts'),
    },
    recommendations: {
      getCollection: async () => {
        try {
          return await http.get<RecommendationCollectionResponse>('/recommendations/collection')
        } catch (error) {
          if (error instanceof ApiError && error.status === 202) {
            return { status: 'refreshing' as const, retryAfter: 2 as const }
          }
          throw error
        }
      },
    },
    playlists: {
      getAll: (params?: { limit?: number; offset?: number; trackId?: string }) =>
        http.get<Paginated<PlaylistSummary>>('/playlists', { query: params }),
      getById: (id: string) => http.get<PlaylistDetails>(`/playlists/${encodeURIComponent(id)}`),
      create: (body: CreatePlaylistRequest) => http.post<PlaylistDetails>('/playlists', { body }),
      update: (id: string, body: UpdatePlaylistRequest) =>
        http.patch<PlaylistDetails>(`/playlists/${encodeURIComponent(id)}`, { body }),
      delete: (id: string) =>
        http.delete<{ success: boolean }>(`/playlists/${encodeURIComponent(id)}`),
      addTrack: (id: string, body: AddPlaylistTrackRequest) =>
        http.post<PlaylistDetails>(`/playlists/${encodeURIComponent(id)}/tracks`, { body }),
      removeTrack: (id: string, trackId: string) =>
        http.delete<PlaylistDetails>(
          `/playlists/${encodeURIComponent(id)}/tracks/${encodeURIComponent(trackId)}`,
        ),
      reorderTracks: (id: string, body: ReorderPlaylistTracksRequest) =>
        http.patch<PlaylistDetails>(`/playlists/${encodeURIComponent(id)}/tracks/reorder`, {
          body,
        }),
    },
    player: {
      getState: () => http.get<PlayerState>('/player/state'),
      play: (body: PlayTrackRequest) => http.post<PlayerState>('/player/play', { body }),
      pause: () => http.post<PlayerState>('/player/pause'),
      resume: () => http.post<PlayerState>('/player/resume'),
      next: () => http.post<PlayerState>('/player/next'),
      previous: () => http.post<PlayerState>('/player/previous'),
      seek: (body: SeekTrackRequest) => http.post<PlayerState>('/player/seek', { body }),
      emitEvent: (body: PlayerEventRequest) =>
        http.post<PlayerEventResponse>('/player/event', { body }),
    },
    library: {
      addFavoriteTrack: (id: string) =>
        http.post<{ success: boolean }>(`/library/favorites/tracks/${encodeURIComponent(id)}`),
      removeFavoriteTrack: (id: string) =>
        http.delete<{ success: boolean }>(`/library/favorites/tracks/${encodeURIComponent(id)}`),
      getFavoriteStatus: (ids: string[]) =>
        http.get<FavoriteStatusResponse>('/library/favorites/tracks/status', {
          query: { ids: ids.join(',') },
        }),
      getFavorites: (params?: { limit?: number; offset?: number }) =>
        http.get<Paginated<FavoriteTrackSummary>>('/library/favorites/tracks', { query: params }),

      addFavoriteArtist: (id: string) =>
        http.post<{ success: boolean }>(`/library/favorites/artists/${encodeURIComponent(id)}`),
      removeFavoriteArtist: (id: string) =>
        http.delete<{ success: boolean }>(`/library/favorites/artists/${encodeURIComponent(id)}`),
      getFavoriteArtists: (params?: { limit?: number; offset?: number }) =>
        http.get<Paginated<FavoriteArtistSummary>>('/library/favorites/artists', {
          query: params,
        }),
      getFavoriteArtistStatus: (ids: string[]) =>
        http.get<FavoriteStatusResponse>('/library/favorites/artists/status', {
          query: { ids: ids.join(',') },
        }),

      addFavoriteAlbum: (id: string) =>
        http.post<{ success: boolean }>(`/library/favorites/albums/${encodeURIComponent(id)}`),
      removeFavoriteAlbum: (id: string) =>
        http.delete<{ success: boolean }>(`/library/favorites/albums/${encodeURIComponent(id)}`),
      getFavoriteAlbums: (params?: { limit?: number; offset?: number }) =>
        http.get<Paginated<FavoriteAlbumSummary>>('/library/favorites/albums', {
          query: params,
        }),
      getFavoriteAlbumStatus: (ids: string[]) =>
        http.get<FavoriteStatusResponse>('/library/favorites/albums/status', {
          query: { ids: ids.join(',') },
        }),
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>
