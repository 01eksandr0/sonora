import type { AlbumSummary, ArtistSummary, TrackSummary } from './catalog.js'
import type { MusicProviderName } from './provider.js'

export interface FavoriteTrackSummary extends TrackSummary {
  id: string
  provider: MusicProviderName
  createdAt: string
}

export interface FavoriteArtistSummary extends ArtistSummary {
  id: string
  createdAt: string
}

export interface FavoriteAlbumSummary extends AlbumSummary {
  id: string
  createdAt: string
}

export interface FavoriteStatusResponse {
  [trackProviderId: string]: boolean
}
