import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import type { ImageSet, TrackSummary, PlayerContext } from '@music-app/shared-types'
import { CacheService } from '../../infrastructure/cache/cache.service.js'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { PlayerQueueService } from './player-queue.service.js'
import type { PlayerSessionState } from './player.types.js'

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days

// Contexts with a fixed track order.
const ORDERED_CONTEXTS = new Set<PlayerContext['type']>([
  'collection',
  'album',
  'playlist',
  'favorites',
])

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
export class PlayerService {
  private readonly logger = new Logger(PlayerService.name)

  constructor(
    private readonly cacheService: CacheService,
    private readonly catalogService: CatalogService,
    private readonly playerQueueService: PlayerQueueService,
    private readonly prisma: PrismaService,
  ) {}

  private getSessionKey(userId: string): string {
    return `player:session:${userId}`
  }

  async getState(userId: string): Promise<PlayerSessionState> {
    const key = this.getSessionKey(userId)
    const session = await this.cacheService.get<PlayerSessionState>(key)

    if (session) {
      if (session.currentTrack) {
        session.isLiked = await this.checkIsLiked(userId, session.currentTrack.providerId)
      }
      return session
    }

    return {
      userId,
      currentTrack: null,
      isPlaying: false,
      progressMs: 0,
      volume: 70,
      updatedAt: Date.now(),
      history: [],
      queue: [],
      isLiked: false,
    }
  }

  async play(
    userId: string,
    trackId: string,
    context?: PlayerContext,
  ): Promise<PlayerSessionState> {
    const track = await this.catalogService.getFreshTrack(trackId)

    if (!track) {
      throw new NotFoundException(`Track ${trackId} not found`)
    }

    const currentState = await this.getState(userId)
    const isPlaylistOrFavorites = context?.type === 'playlist' || context?.type === 'favorites'

    const history = isPlaylistOrFavorites ? [] : [...currentState.history]

    if (
      !isPlaylistOrFavorites &&
      currentState.currentTrack &&
      currentState.currentTrack.providerId !== track.providerId
    ) {
      history.unshift(currentState.currentTrack)

      if (history.length > 50) history.pop()
    }

    // Populate history with tracks preceding the current playlist track.
    if (context?.type === 'playlist' && context.id) {
      try {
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

          const trackIdx = playlistTracks.findIndex((item) => item.providerId === track.providerId)

          if (trackIdx > 0) {
            history.unshift(...playlistTracks.slice(0, trackIdx).reverse())
            history.length = Math.min(history.length, 50)
          }
        }
      } catch (err) {
        this.logger.warn(`Failed to load playlist history: ${(err as Error).message}`)
      }
    }

    // Populate history with favorites added before the current track.
    if (context?.type === 'favorites') {
      try {
        const currentFavorite = await this.prisma.favoriteTrack.findFirst({
          where: {
            userId,
            provider: 'DEEZER',
            providerId: track.providerId,
          },
        })

        if (currentFavorite) {
          const previousFavorites = await this.prisma.favoriteTrack.findMany({
            where: {
              userId,
              provider: 'DEEZER',
              OR: [
                { createdAt: { gt: currentFavorite.createdAt } },
                {
                  createdAt: currentFavorite.createdAt,
                  id: { gt: currentFavorite.id },
                },
              ],
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 50,
          })

          const previousTracks: TrackSummary[] = previousFavorites.map((favorite) => ({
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
          }))

          history.unshift(...previousTracks.reverse())
          history.length = Math.min(history.length, 50)
        }
      } catch (err) {
        this.logger.warn(`Failed to load favorites history: ${(err as Error).message}`)
      }
    }

    // Preserve collection history behavior.
    if (context?.type === 'collection') {
      try {
        const collection = await this.prisma.recommendationCollection.findUnique({
          where: { userId },
        })

        if (collection && Array.isArray(collection.tracks)) {
          const collectionTracks = collection.tracks as unknown as TrackSummary[]
          const trackIdx = collectionTracks.findIndex(
            (item) => item.providerId === track.providerId,
          )

          if (trackIdx > 0) {
            history.unshift(...collectionTracks.slice(0, trackIdx).reverse())
            history.length = Math.min(history.length, 50)
          }
        }
      } catch (err) {
        this.logger.warn(`Failed to load collection history: ${(err as Error).message}`)
      }
    }

    const excludeIds = this.buildExcludeIds(track, history, [], context)

    const upcoming = await this.playerQueueService.getUpcomingCandidates(
      track,
      context,
      excludeIds,
      userId,
    )

    const isLiked = await this.checkIsLiked(userId, track.providerId)

    const newState: PlayerSessionState = {
      userId,
      currentTrack: track,
      isPlaying: true,
      progressMs: 0,
      volume: currentState.volume ?? 70,
      updatedAt: Date.now(),
      history,
      queue: upcoming,
      context,
      isLiked,
    }

    await this.saveSession(newState)
    return newState
  }

  async pause(userId: string): Promise<PlayerSessionState> {
    const state = await this.getState(userId)
    state.isPlaying = false
    state.updatedAt = Date.now()
    await this.saveSession(state)
    return state
  }

  async resume(userId: string): Promise<PlayerSessionState> {
    const state = await this.getState(userId)

    if (state.currentTrack) {
      state.isPlaying = true
      state.updatedAt = Date.now()
      await this.saveSession(state)
    }

    return state
  }

  async next(userId: string): Promise<PlayerSessionState> {
    const state = await this.getState(userId)
    const current = state.currentTrack

    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: {
        autoplaySimilarTracks: true,
        hideExplicitTracks: true,
      },
    })

    const isAutoplayDisabled = settings?.autoplaySimilarTracks === false
    let rebuiltQueueWithoutAutoplay = false

    if (isAutoplayDisabled && current && state.context?.type !== 'playlist') {
      const excludeIds = this.buildExcludeIds(current, state.history, [], state.context)

      state.queue = await this.playerQueueService.getUpcomingCandidates(
        current,
        state.context,
        excludeIds,
        userId,
      )
      rebuiltQueueWithoutAutoplay = true
    }

    if (current) {
      state.history.unshift(current)
      if (state.history.length > 50) state.history.pop()
    }
    if (settings?.hideExplicitTracks) {
      state.queue = state.queue.filter((track) => !track.explicit)
    }

    // If queue is empty or low, replenish (playlists load all remaining tracks at play()).
    if (
      !rebuiltQueueWithoutAutoplay &&
      state.context?.type !== 'playlist' &&
      state.queue.length <= 2 &&
      current
    ) {
      const excludeIds = this.buildExcludeIds(current, state.history, state.queue, state.context)
      const cursorTrack =
        state.context?.type === 'favorites' ? (state.queue.at(-1) ?? current) : current
      const candidates = await this.playerQueueService.getUpcomingCandidates(
        cursorTrack,
        state.context,
        excludeIds,
        userId,
      )
      state.queue.push(...candidates)
    }

    const queued = state.queue.shift()
    const nextTrack = queued ? await this.withFreshPreview(queued) : null

    state.currentTrack = nextTrack
    state.isPlaying = !!nextTrack
    state.progressMs = 0
    state.updatedAt = Date.now()
    state.isLiked = nextTrack ? await this.checkIsLiked(userId, nextTrack.providerId) : false

    await this.saveSession(state)
    return state
  }

  async previous(userId: string): Promise<PlayerSessionState> {
    const state = await this.getState(userId)

    // Restart current track if it has played for more than 3 seconds.
    if (state.progressMs > 3000 || state.history.length === 0) {
      state.progressMs = 0
      state.isPlaying = !!state.currentTrack
      state.updatedAt = Date.now()
      await this.saveSession(state)
      return state
    }

    const prevTrack = await this.withFreshPreview(state.history.shift()!)

    if (state.currentTrack) {
      state.queue.unshift(state.currentTrack)
    }

    state.currentTrack = prevTrack
    state.progressMs = 0
    state.isPlaying = true
    state.updatedAt = Date.now()
    state.isLiked = await this.checkIsLiked(userId, prevTrack.providerId)

    await this.saveSession(state)
    return state
  }

  async seek(userId: string, positionSec: number): Promise<PlayerSessionState> {
    const state = await this.getState(userId)
    state.progressMs = Math.max(0, positionSec * 1000)
    state.updatedAt = Date.now()
    await this.saveSession(state)
    return state
  }

  async emitEvent(
    userId: string,
    trackId: string,
    event: 'started' | 'listened_10s' | 'completed' | 'skipped',
    durationSec: number,
    playbackId?: string,
  ): Promise<{ playbackId: string }> {
    // One row per listen: 'started' opens it and returns its id; later events update exactly that row.
    if (event !== 'started') {
      const listen = playbackId
        ? await this.prisma.listeningHistory.findFirst({
            where: { id: playbackId, userId, providerId: trackId },
          })
        : null

      if (!listen) throw new NotFoundException('Playback not found')

      await this.prisma.listeningHistory.update({
        where: { id: listen.id },
        data: {
          listenedSeconds: Math.max(listen.listenedSeconds, durationSec),
          completed: listen.completed || event === 'completed',
        },
      })

      return { playbackId: listen.id }
    }

    const state = await this.getState(userId)
    const track = state.currentTrack?.providerId === trackId ? state.currentTrack : null

    const listen = await this.prisma.listeningHistory.create({
      data: {
        userId,
        provider: 'DEEZER',
        providerId: trackId,
        trackTitle: track?.title || 'Unknown Track',
        artistName: track?.artist.name || 'Unknown Artist',
        albumTitle: track?.album.title || null,
        coverUrl: track?.album.cover.small || null,
        listenedSeconds: durationSec,
        completed: false,
      },
    })

    return { playbackId: listen.id }
  }

  private buildExcludeIds(
    current: TrackSummary,
    history: TrackSummary[],
    queue: TrackSummary[],
    context?: PlayerContext,
  ): Set<string> {
    const ids = [current, ...queue]

    if (!context || !ORDERED_CONTEXTS.has(context.type)) {
      ids.push(...history)
    }

    return new Set(ids.map((track) => track.providerId))
  }

  // Queue/history tracks may outlive their signed preview URL.
  private async withFreshPreview(track: TrackSummary): Promise<TrackSummary> {
    try {
      const fresh = await this.catalogService.getFreshTrack(track.providerId)
      return { ...track, previewUrl: fresh.previewUrl ?? track.previewUrl }
    } catch {
      return track
    }
  }

  private async checkIsLiked(userId: string, providerId: string): Promise<boolean> {
    const count = await this.prisma.favoriteTrack.count({
      where: {
        userId,
        provider: 'DEEZER',
        providerId,
      },
    })

    return count > 0
  }

  private async saveSession(state: PlayerSessionState): Promise<void> {
    const key = this.getSessionKey(state.userId)
    await this.cacheService.set(key, state, SESSION_TTL_SECONDS)
  }
}
