import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import type {
  FavoriteStatusResponse,
  FavoriteTrackSummary,
  ImageSet,
  Paginated,
} from '@music-app/shared-types'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { CatalogService } from '../catalog/catalog.service.js'

function toImageSet(value: unknown, fallbackUrl?: string | null): ImageSet {
  const cover =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}

  const small = typeof cover.small === 'string' ? cover.small : (fallbackUrl ?? null)
  const medium = typeof cover.medium === 'string' ? cover.medium : (fallbackUrl ?? null)
  const large = typeof cover.large === 'string' ? cover.large : (fallbackUrl ?? null)
  const xl = typeof cover.xl === 'string' ? cover.xl : (fallbackUrl ?? null)

  return { small, medium, large, xl }
}

function hasCoverImages(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const cover = value as Record<string, unknown>
  return Boolean(cover.small || cover.medium || cover.large || cover.xl)
}

@Injectable()
export class LibraryService {
  private readonly logger = new Logger(LibraryService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogService: CatalogService,
  ) {}

  async addFavoriteTrack(userId: string, trackId: string): Promise<boolean> {
    const track = await this.catalogService.getTrack(trackId)
    if (!track) {
      throw new NotFoundException(`Track ${trackId} not found`)
    }

    const metadata = {
      title: track.title,
      titleVersion: track.titleVersion,
      artistProviderId: track.artist.providerId,
      albumProviderId: track.album.providerId,
      artistName: track.artist.name,
      albumTitle: track.album.title,
      coverUrl: track.album.cover.small || null,
      cover: { ...track.album.cover },
      duration: track.duration,
      explicit: track.explicit,
      // Signed Deezer preview URLs expire in ~15 min; playback fetches a fresh one via the player.
      previewUrl: null,
    }

    await this.prisma.favoriteTrack.upsert({
      where: {
        userId_provider_providerId: {
          userId,
          provider: 'DEEZER',
          providerId: trackId,
        },
      },
      create: {
        userId,
        provider: 'DEEZER',
        providerId: trackId,
        ...metadata,
      },
      update: metadata,
    })

    return true
  }

  async removeFavoriteTrack(userId: string, trackId: string): Promise<boolean> {
    await this.prisma.favoriteTrack.deleteMany({
      where: {
        userId,
        provider: 'DEEZER',
        providerId: trackId,
      },
    })
    return true
  }

  async getFavoriteStatus(userId: string, trackIds: string[]): Promise<FavoriteStatusResponse> {
    if (!trackIds.length) return {}

    const favorites = await this.prisma.favoriteTrack.findMany({
      where: {
        userId,
        provider: 'DEEZER',
        providerId: { in: trackIds },
      },
      select: { providerId: true },
    })

    const statusMap: FavoriteStatusResponse = {}
    for (const id of trackIds) {
      statusMap[id] = false
    }
    for (const fav of favorites) {
      statusMap[fav.providerId] = true
    }

    return statusMap
  }

  async getFavorites(
    userId: string,
    limit = 50,
    offset = 0,
  ): Promise<Paginated<FavoriteTrackSummary>> {
    const [items, total] = await Promise.all([
      this.prisma.favoriteTrack.findMany({
        where: { userId, provider: 'DEEZER' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: offset,
      }),
      this.prisma.favoriteTrack.count({
        where: { userId, provider: 'DEEZER' },
      }),
    ])

    // Lazy backfill for older rows missing artist/album provider IDs or full cover images.
    const needsBackfill = items.filter(
      (item) => !item.artistProviderId || !item.albumProviderId || !hasCoverImages(item.cover),
    )

    for (let i = 0; i < needsBackfill.length; i += 5) {
      const batch = needsBackfill.slice(i, i + 5)
      await Promise.allSettled(
        batch.map(async (item) => {
          try {
            const track = await this.catalogService.getTrack(item.providerId)
            if (!track) return

            item.titleVersion = track.titleVersion
            item.explicit = track.explicit
            item.artistProviderId = track.artist.providerId
            item.albumProviderId = track.album.providerId
            item.cover = { ...track.album.cover }
            item.coverUrl = track.album.cover.small || item.coverUrl

            await this.prisma.favoriteTrack
              .update({
                where: { id: item.id },
                data: {
                  titleVersion: track.titleVersion,
                  explicit: track.explicit,
                  artistProviderId: track.artist.providerId,
                  albumProviderId: track.album.providerId,
                  cover: { ...track.album.cover },
                  coverUrl: track.album.cover.small || null,
                },
              })
              .catch((err) => {
                this.logger.warn(
                  `Failed to persist favorite backfill for ${item.providerId}: ${(err as Error).message}`,
                )
              })
          } catch (err) {
            this.logger.warn(
              `Failed to backfill favorite ${item.providerId}: ${(err as Error).message}`,
            )
          }
        }),
      )
    }

    return {
      items: items.map((item) => ({
        id: item.id,
        provider: 'deezer',
        providerId: item.providerId,
        title: item.title,
        titleVersion: item.titleVersion,
        artist: {
          provider: 'deezer',
          providerId: item.artistProviderId ?? '',
          name: item.artistName,
        },
        album: {
          provider: 'deezer',
          providerId: item.albumProviderId ?? '',
          title: item.albumTitle ?? '',
          cover: toImageSet(item.cover, item.coverUrl),
        },
        createdAt: item.createdAt.toISOString(),
        duration: item.duration,
        previewUrl: null,
        explicit: item.explicit,
      })),
      pagination: {
        total,
        limit,
        offset,
        hasNext: offset + items.length < total,
      },
    }
  }
}
