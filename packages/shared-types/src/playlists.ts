import type { ImageSet } from './image.js'
import type { TrackSummary } from './catalog.js'

export interface PlaylistSummary {
  id: string
  title: string
  description: string | null
  cover: ImageSet | null
  isPublic: boolean
  tracksCount: number
  isOwner: boolean
  containsTrack?: boolean
  createdAt: string
  updatedAt: string
}

export interface PlaylistTrackItem {
  id: string
  position: number
  addedAt: string
  track: TrackSummary
}

export interface PlaylistDetails extends PlaylistSummary {
  tracks: PlaylistTrackItem[]
}

export interface CreatePlaylistRequest {
  title: string
  description?: string | null
  isPublic?: boolean
  trackId?: string
}

export interface UpdatePlaylistRequest {
  title?: string
  description?: string | null
  isPublic?: boolean
}

export interface AddPlaylistTrackRequest {
  trackId: string
}

export interface ReorderPlaylistTracksRequest {
  trackIds: string[]
}
