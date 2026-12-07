import type { TrackSummary } from './catalog.js'
import type { MusicProviderName } from './provider.js'

export interface FavoriteTrackSummary extends TrackSummary {
  id: string
  provider: MusicProviderName
  createdAt: string
}

export interface FavoriteStatusResponse {
  [trackProviderId: string]: boolean
}
