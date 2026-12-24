import { Injectable, Logger } from '@nestjs/common'
import type { ImageSet, TrackSummary, PlayerContext } from '@music-app/shared-types'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { CatalogService } from '../catalog/catalog.service.js'

function toImageSet(value: unknown, fallbackUrl?: string | null): ImageSet {
  const cover =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}

  return {
    small: typeof cover.small === 'string' ? cover.small : (fallbackUrl ?? null),
    medium: typeof cover.medium === 'string' ? cover.medium : (fallbackUrl ?? null),
    large: typeof cover.large === 'string' ? cover.large : (fallbackUrl ?? null),
    xl: typeof cover.xl === 'string' ? cover.xl : (fallbackUrl ?? null),
  }
}

@Injectable()
export class PlayerQueueService {
  private readonly logger = new Logger(PlayerQueueService.name)

  constructor(
    private readonly catalogService: CatalogService,
    private readonly prisma: PrismaService,
  ) {}

  async getUpcomingCandidates(
    currentTrack: TrackSummary,
    context?: PlayerContext,
    excludeIds: Set<string> = new Set(),
    userId?: string,
  ): Promise<TrackSummary[]> {
    const candidates: TrackSummary[] = []

    try {
      if (context?.type === 'collection' && userId) {
        const collection = await this.prisma.recommendationCollection.findUnique({
          where: { userId },
        })

        if (collection && Array.isArray(collection.tracks)) {
          const collectionTracks = collection.tracks as unknown as TrackSummary[]
          const trackIdx = collectionTracks.findIndex(
            (track) => track.providerId === currentTrack.providerId,
          )

          if (trackIdx !== -1) {
            candidates.push(...collectionTracks.slice(trackIdx + 1))
          } else {
            candidates.push(...collectionTracks)
          }
        }
      } else if (context?.type === 'playlist' && context.id && userId) {
        const playlist = await this.prisma.playlist.findFirst({
          where: {
            id: context.id,
            OR: [{ userId }, { isPublic: true }],
          },
          include: {
            tracks: {
              orderBy: { position: 'asc' },
              include: {
                track: {
                  include: {
                    artist: true,
                    album: true,
                  },
                },
              },
            },
          },
        })

        if (playlist) {
          const playlistTracks: TrackSummary[] = playlist.tracks.map(({ track }) => ({
            provider: 'deezer',
            providerId: track.providerId,
            title: track.title,
            titleVersion: track.titleVersion,
            duration: track.duration,
            previewUrl: track.previewUrl,
            explicit: track.explicit,
            artist: {
              provider: 'deezer',
              providerId: track.artist.providerId,
              name: track.artist.name,
            },
            album: {
              provider: 'deezer',
              providerId: track.album.providerId,
              title: track.album.title,
              cover: toImageSet(track.album.cover),
            },
          }))

          const trackIdx = playlistTracks.findIndex(
            (track) => track.providerId === currentTrack.providerId,
          )

          if (trackIdx !== -1) {
            candidates.push(...playlistTracks.slice(trackIdx + 1))
          }
        }
      } else if (context?.type === 'favorites' && userId) {
        const currentFavorite = await this.prisma.favoriteTrack.findFirst({
          where: {
            userId,
            provider: 'DEEZER',
            providerId: currentTrack.providerId,
          },
        })

        if (currentFavorite) {
          const upcomingFavorites = await this.prisma.favoriteTrack.findMany({
            where: {
              userId,
              provider: 'DEEZER',
              OR: [
                { createdAt: { lt: currentFavorite.createdAt } },
                {
                  createdAt: currentFavorite.createdAt,
                  id: { lt: currentFavorite.id },
                },
              ],
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 50,
          })

          candidates.push(
            ...upcomingFavorites.map((favorite): TrackSummary => ({
              provider: 'deezer',
              providerId: favorite.providerId,
              title: favorite.title,
              titleVersion: favorite.titleVersion,
              duration: favorite.duration,
              previewUrl: favorite.previewUrl,
              explicit: favorite.explicit,
              artist: {
                provider: 'deezer',
                providerId: favorite.artistProviderId ?? '',
                name: favorite.artistName,
              },
              album: {
                provider: 'deezer',
                providerId: favorite.albumProviderId ?? '',
                title: favorite.albumTitle ?? '',
                cover: toImageSet(favorite.cover, favorite.coverUrl),
              },
            })),
          )
        }
      } else if (context?.type === 'search' && context.query) {
        const searchRes = await this.catalogService.search(context.query, 25, 0)
        const trackIdx = searchRes.tracks.items.findIndex(
          (track) => track.providerId === currentTrack.providerId,
        )

        if (trackIdx !== -1) {
          candidates.push(...searchRes.tracks.items.slice(trackIdx + 1))
        } else {
          candidates.push(...searchRes.tracks.items)
        }
      } else if (context?.type === 'artist' && context.id) {
        const artistTracks = await this.catalogService.getArtistTopTracks(context.id, 25, 0)
        const trackIdx = artistTracks.items.findIndex(
          (track) => track.providerId === currentTrack.providerId,
        )

        if (trackIdx !== -1) {
          candidates.push(...artistTracks.items.slice(trackIdx + 1))
        } else {
          candidates.push(...artistTracks.items)
        }
      } else if (context?.type === 'album' && context.id) {
        const album = await this.catalogService.getAlbum(context.id)

        if (album.tracks) {
          const trackIdx = album.tracks.findIndex(
            (track) => track.providerId === currentTrack.providerId,
          )

          if (trackIdx !== -1) {
            candidates.push(...album.tracks.slice(trackIdx + 1))
          } else {
            candidates.push(...album.tracks)
          }
        }
      }
    } catch (err) {
      this.logger.warn(`Failed to fetch contextual candidates: ${(err as Error).message}`)
    }

    const isOrderedContext = context?.type === 'playlist' || context?.type === 'favorites'

    const autoplaySettings = userId
      ? await this.prisma.userSettings.findUnique({
          where: { userId },
          select: {
            autoplaySimilarTracks: true,
            hideExplicitTracks: true,
          },
        })
      : null

    const shouldAutoplaySimilarTracks = autoplaySettings?.autoplaySimilarTracks ?? true
    const shouldHideExplicitTracks = autoplaySettings?.hideExplicitTracks ?? false

    // Do not add unrelated tracks when playing a playlist or favorites.
    if (
      shouldAutoplaySimilarTracks &&
      !isOrderedContext &&
      candidates.filter((track) => !excludeIds.has(track.providerId)).length < 5 &&
      currentTrack.artist?.providerId
    ) {
      try {
        const artistTracks = await this.catalogService.getArtistTopTracks(
          currentTrack.artist.providerId,
          20,
          0,
        )
        candidates.push(...artistTracks.items)
      } catch (err) {
        this.logger.warn(`Failed to fetch artist top tracks fallback: ${(err as Error).message}`)
      }
    }

    // Charts fallback is also disabled for playlists and favorites.
    if (
      !isOrderedContext &&
      shouldAutoplaySimilarTracks &&
      candidates.filter((track) => !excludeIds.has(track.providerId)).length < 5
    ) {
      try {
        const charts = await this.catalogService.getCharts()
        candidates.push(...charts.tracks)
      } catch (err) {
        this.logger.warn(`Failed to fetch charts fallback: ${(err as Error).message}`)
      }
    }

    // Deduplicate candidates while preserving their original order.
    // Playlists and favorites store previewUrl as null and fetch fresh previews on playback.
    const result: TrackSummary[] = []
    const seen = new Set(excludeIds)

    for (const track of candidates) {
      if (
        (!shouldHideExplicitTracks || !track.explicit) &&
        (isOrderedContext || track.previewUrl) &&
        !seen.has(track.providerId)
      ) {
        seen.add(track.providerId)
        result.push(track)

        if (!isOrderedContext && result.length >= 25) break
        if (context?.type === 'favorites' && result.length >= 50) break
      }
    }

    return result
  }
}
