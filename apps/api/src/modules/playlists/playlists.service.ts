import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import type {
  PlaylistDetails,
  PlaylistSummary,
  Paginated,
  TrackDetails,
} from '@music-app/shared-types'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { Prisma } from '../../generated/prisma/client.js'
import { CatalogService } from '../catalog/catalog.service.js'

function toImageSet(value: unknown) {
  const cover =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}

  return {
    small: typeof cover.small === 'string' ? cover.small : null,
    medium: typeof cover.medium === 'string' ? cover.medium : null,
    large: typeof cover.large === 'string' ? cover.large : null,
    xl: typeof cover.xl === 'string' ? cover.xl : null,
  }
}

@Injectable()
export class PlaylistsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogService: CatalogService,
  ) {}

  private async lockOwnedPlaylist(
    tx: Prisma.TransactionClient,
    playlistId: string,
    userId: string,
  ) {
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM playlists
      WHERE id = ${playlistId}
      FOR UPDATE
    `

    const playlist = await tx.playlist.findUnique({
      where: { id: playlistId },
    })

    if (!playlist) {
      throw new NotFoundException(`Playlist ${playlistId} not found`)
    }

    if (playlist.userId !== userId) {
      throw new ForbiddenException('You do not own this playlist')
    }

    return playlist
  }

  private async saveTrack(tx: Prisma.TransactionClient, track: TrackDetails) {
    const artist = await tx.artist.upsert({
      where: {
        provider_providerId: {
          provider: 'DEEZER',
          providerId: track.artist.providerId,
        },
      },
      create: {
        provider: 'DEEZER',
        providerId: track.artist.providerId,
        name: track.artist.name,
      },
      update: {
        name: track.artist.name,
      },
    })

    const album = await tx.album.upsert({
      where: {
        provider_providerId: {
          provider: 'DEEZER',
          providerId: track.album.providerId,
        },
      },
      create: {
        provider: 'DEEZER',
        providerId: track.album.providerId,
        title: track.album.title,
        artistId: artist.id,
        cover: { ...track.album.cover },
      },
      update: {
        title: track.album.title,
        artistId: artist.id,
        cover: { ...track.album.cover },
      },
    })

    return tx.track.upsert({
      where: {
        provider_providerId: {
          provider: 'DEEZER',
          providerId: track.providerId,
        },
      },
      create: {
        provider: 'DEEZER',
        providerId: track.providerId,
        title: track.title,
        titleVersion: track.titleVersion,
        duration: track.duration,
        previewUrl: null,
        explicit: track.explicit,
        artistId: artist.id,
        albumId: album.id,
      },
      update: {
        title: track.title,
        titleVersion: track.titleVersion,
        duration: track.duration,
        explicit: track.explicit,
        artistId: artist.id,
        albumId: album.id,
        previewUrl: null,
      },
    })
  }

  async createPlaylist(
    userId: string,
    data: {
      title: string
      description?: string | null
      isPublic?: boolean
      trackId?: string
    },
  ): Promise<PlaylistDetails> {
    const track = data.trackId ? await this.catalogService.getTrack(data.trackId) : null

    if (data.trackId && !track) {
      throw new NotFoundException(`Track ${data.trackId} not found`)
    }

    const playlist = await this.prisma.$transaction(async (tx) => {
      const userSettings = await tx.userSettings.findUnique({
        where: { userId },
        select: { defaultPlaylistIsPublic: true },
      })

      const created = await tx.playlist.create({
        data: {
          userId,
          title: data.title,
          description: data.description ?? null,
          isPublic: data.isPublic ?? userSettings?.defaultPlaylistIsPublic ?? false,
        },
      })
      if (track) {
        const savedTrack = await this.saveTrack(tx, track)

        await tx.playlistTrack.create({
          data: {
            playlistId: created.id,
            trackId: savedTrack.id,
            position: 0,
          },
        })
      }

      return created
    })

    return this.getPlaylistById(playlist.id, userId)
  }

  async getPlaylists(
    userId: string,
    limit = 25,
    offset = 0,
    trackId?: string,
  ): Promise<Paginated<PlaylistSummary>> {
    const where = { userId }
    const [playlists, total] = await Promise.all([
      this.prisma.playlist.findMany({
        where,
        include: {
          _count: {
            select: { tracks: true },
          },
          tracks: {
            where: { position: 0 },
            include: { track: { select: { album: true } } },
            take: 1,
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.playlist.count({ where }),
    ])

    const matchingPlaylistIds =
      trackId && playlists.length
        ? new Set(
            (
              await this.prisma.playlistTrack.findMany({
                where: {
                  playlistId: { in: playlists.map((p) => p.id) },
                  track: {
                    provider: 'DEEZER',
                    providerId: trackId,
                  },
                },
                select: { playlistId: true },
              })
            ).map((item) => item.playlistId),
          )
        : null

    return {
      items: playlists.map((playlist) => ({
        id: playlist.id,
        title: playlist.title,
        description: playlist.description,
        cover: playlist.coverUrl
          ? {
              small: playlist.coverUrl,
              medium: playlist.coverUrl,
              large: playlist.coverUrl,
              xl: playlist.coverUrl,
            }
          : playlist.tracks[0]
            ? toImageSet(playlist.tracks[0].track.album.cover)
            : null,
        isPublic: playlist.isPublic,
        tracksCount: playlist._count.tracks,
        isOwner: true,
        ...(matchingPlaylistIds ? { containsTrack: matchingPlaylistIds.has(playlist.id) } : {}),
        createdAt: playlist.createdAt.toISOString(),
        updatedAt: playlist.updatedAt.toISOString(),
      })),
      pagination: {
        total,
        limit,
        offset,
        hasNext: offset + playlists.length < total,
      },
    }
  }

  async getPlaylistById(playlistId: string, userId: string): Promise<PlaylistDetails> {
    const playlist = await this.prisma.playlist.findUnique({
      where: { id: playlistId },
      include: {
        _count: {
          select: { tracks: true },
        },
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

    if (!playlist) {
      throw new NotFoundException(`Playlist ${playlistId} not found`)
    }

    const isOwner = playlist.userId === userId

    if (!isOwner && !playlist.isPublic) {
      throw new ForbiddenException('You do not have access to this playlist')
    }

    const firstTrack = playlist.tracks[0]?.track

    const cover = playlist.coverUrl
      ? {
          small: playlist.coverUrl,
          medium: playlist.coverUrl,
          large: playlist.coverUrl,
          xl: playlist.coverUrl,
        }
      : firstTrack
        ? toImageSet(firstTrack.album.cover)
        : null

    return {
      id: playlist.id,
      title: playlist.title,
      description: playlist.description,
      cover,
      isPublic: playlist.isPublic,
      tracksCount: playlist._count.tracks,
      isOwner,
      createdAt: playlist.createdAt.toISOString(),
      updatedAt: playlist.updatedAt.toISOString(),
      tracks: playlist.tracks.map((item) => ({
        id: item.track.providerId,
        position: item.position,
        addedAt: item.addedAt.toISOString(),
        track: {
          provider: 'deezer',
          providerId: item.track.providerId,
          title: item.track.title,
          titleVersion: item.track.titleVersion,
          duration: item.track.duration,
          previewUrl: item.track.previewUrl,
          explicit: item.track.explicit,
          artist: {
            provider: 'deezer',
            providerId: item.track.artist.providerId,
            name: item.track.artist.name,
          },
          album: {
            provider: 'deezer',
            providerId: item.track.album.providerId,
            title: item.track.album.title,
            cover: toImageSet(item.track.album.cover),
          },
        },
      })),
    }
  }

  async updatePlaylist(
    playlistId: string,
    userId: string,
    data: {
      title?: string
      description?: string | null
      isPublic?: boolean
    },
  ): Promise<PlaylistDetails> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOwnedPlaylist(tx, playlistId, userId)

      await tx.playlist.update({
        where: { id: playlistId },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.isPublic !== undefined ? { isPublic: data.isPublic } : {}),
        },
      })
    })

    return this.getPlaylistById(playlistId, userId)
  }

  async deletePlaylist(playlistId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOwnedPlaylist(tx, playlistId, userId)

      await tx.playlist.delete({
        where: { id: playlistId },
      })
    })

    return { success: true }
  }

  async addTrack(playlistId: string, userId: string, trackId: string): Promise<PlaylistDetails> {
    // Fetch track metadata before opening the database transaction.
    const trackDetails = await this.catalogService.getTrack(trackId)
    if (!trackDetails) {
      throw new NotFoundException(`Track ${trackId} not found`)
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockOwnedPlaylist(tx, playlistId, userId)

        const savedTrack = await this.saveTrack(tx, trackDetails)

        const existingTrack = await tx.playlistTrack.findUnique({
          where: {
            playlistId_trackId: {
              playlistId,
              trackId: savedTrack.id,
            },
          },
        })

        // Adding the same track twice is idempotent.
        if (existingTrack) {
          return
        }

        const aggregate = await tx.playlistTrack.aggregate({
          where: { playlistId },
          _max: { position: true },
        })

        const nextPosition = (aggregate._max.position ?? -1) + 1

        await tx.playlistTrack.create({
          data: {
            playlistId,
            trackId: savedTrack.id,
            position: nextPosition,
          },
        })

        await tx.playlist.update({
          where: { id: playlistId },
          data: { updatedAt: new Date() },
        })
      })
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err
      }
    }

    return this.getPlaylistById(playlistId, userId)
  }

  async removeTrack(playlistId: string, userId: string, trackId: string): Promise<PlaylistDetails> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOwnedPlaylist(tx, playlistId, userId)

      const track = await tx.track.findUnique({
        where: {
          provider_providerId: {
            provider: 'DEEZER',
            providerId: trackId,
          },
        },
        select: { id: true },
      })

      if (!track) {
        throw new NotFoundException(`Track ${trackId} not found`)
      }

      const playlistTrack = await tx.playlistTrack.findUnique({
        where: {
          playlistId_trackId: {
            playlistId,
            trackId: track.id,
          },
        },
      })

      if (!playlistTrack) {
        throw new NotFoundException('Track is not in this playlist')
      }

      await tx.playlistTrack.delete({
        where: { id: playlistTrack.id },
      })

      const remainingTracks = await tx.playlistTrack.findMany({
        where: { playlistId },
        orderBy: { position: 'asc' },
        select: { id: true },
      })

      for (const [position, item] of remainingTracks.entries()) {
        await tx.playlistTrack.update({
          where: { id: item.id },
          data: { position },
        })
      }

      await tx.playlist.update({
        where: { id: playlistId },
        data: { updatedAt: new Date() },
      })
    })

    return this.getPlaylistById(playlistId, userId)
  }

  async reorderTracks(
    playlistId: string,
    userId: string,
    trackIds: string[],
  ): Promise<PlaylistDetails> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOwnedPlaylist(tx, playlistId, userId)

      const playlistTracks = await tx.playlistTrack.findMany({
        where: { playlistId },
        include: {
          track: {
            select: { providerId: true },
          },
        },
      })

      const currentTrackIds = new Set(playlistTracks.map((item) => item.track.providerId))
      const requestedTrackIds = new Set(trackIds)

      const hasSameTracks =
        trackIds.length === playlistTracks.length &&
        requestedTrackIds.size === trackIds.length &&
        trackIds.every((id) => currentTrackIds.has(id))

      if (!hasSameTracks) {
        throw new BadRequestException('trackIds must contain every playlist track exactly once')
      }

      const playlistTrackByProviderId = new Map(
        playlistTracks.map((item) => [item.track.providerId, item]),
      )

      for (const [position, providerId] of trackIds.entries()) {
        const item = playlistTrackByProviderId.get(providerId)

        if (!item) {
          throw new BadRequestException(`Track ${providerId} not found`)
        }

        await tx.playlistTrack.update({
          where: { id: item.id },
          data: { position },
        })
      }

      await tx.playlist.update({
        where: { id: playlistId },
        data: { updatedAt: new Date() },
      })
    })

    return this.getPlaylistById(playlistId, userId)
  }
}
