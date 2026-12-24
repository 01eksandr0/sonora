import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { RecommendationCollectionResponse, TrackSummary } from '@music-app/shared-types'
import { Prisma } from '../../generated/prisma/browser.js'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { trackCollectionSchema } from './track-summary.schema.js'

type ArtistPreference = {
  name: string
  score: number
}

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogService: CatalogService,
  ) {}

  private async filterExplicitTracks(
    userId: string,
    tracks: TrackSummary[],
  ): Promise<TrackSummary[]> {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { hideExplicitTracks: true },
    })

    if (!settings?.hideExplicitTracks) return tracks

    return tracks.filter((track) => !track.explicit)
  }

  async getCollection(userId: string): Promise<RecommendationCollectionResponse> {
    const now = new Date()

    // Return the cached collection before loading user preferences.
    const existingCollection = await this.prisma.recommendationCollection.findUnique({
      where: { userId },
    })

    if (existingCollection?.nextRefreshAt && existingCollection.nextRefreshAt > now) {
      const parsedTracks = trackCollectionSchema.safeParse(existingCollection.tracks)

      if (parsedTracks.success) {
        return {
          tracks: await this.filterExplicitTracks(userId, parsedTracks.data),
          refreshedAt: existingCollection.refreshedAt?.toISOString() ?? null,
          nextRefreshAt: existingCollection.nextRefreshAt.toISOString(),
        }
      }
    }

    const [profile, favorites, listeningHistory] = await Promise.all([
      this.prisma.tasteProfile.findUnique({
        where: { userId },
        include: { artists: true },
      }),
      this.prisma.favoriteTrack.findMany({
        where: { userId },
        select: { artistName: true },
      }),
      this.prisma.listeningHistory.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        take: 100,
        select: {
          artistName: true,
          listenedSeconds: true,
          completed: true,
        },
      }),
    ])

    const preferences = new Map<string, ArtistPreference>()

    const addPreference = (name: string, score: number) => {
      const normalizedName = name.trim().toLowerCase()

      if (!normalizedName) return

      const existing = preferences.get(normalizedName)

      if (existing) {
        existing.score += score
      } else {
        preferences.set(normalizedName, { name: name.trim(), score })
      }
    }

    // Initial preferences selected during onboarding.
    for (const artist of profile?.artists ?? []) {
      addPreference(artist.artistName, Math.max(0, artist.weight))
    }

    // Liked tracks are a strong positive signal.
    const favoriteCounts = new Map<string, number>()

    for (const favorite of favorites) {
      const key = favorite.artistName.trim().toLowerCase()
      if (!key) continue

      favoriteCounts.set(key, (favoriteCounts.get(key) ?? 0) + 1)

      if (!preferences.has(key)) {
        preferences.set(key, { name: favorite.artistName.trim(), score: 0 })
      }
    }

    for (const [key, count] of favoriteCounts) {
      const artist = preferences.get(key)

      if (artist) {
        artist.score += Math.min(count, 3) * 3
      }
    }

    // Listening activity contributes only when at least 10 seconds were heard.
    const listeningCounts = new Map<string, { name: string; listens: number; completed: number }>()

    for (const listen of listeningHistory) {
      if (listen.listenedSeconds < 10) continue

      const key = listen.artistName.trim().toLowerCase()
      if (!key) continue

      const existing = listeningCounts.get(key)

      if (existing) {
        existing.listens += 1
        if (listen.completed) existing.completed += 1
      } else {
        listeningCounts.set(key, {
          name: listen.artistName.trim(),
          listens: 1,
          completed: listen.completed ? 1 : 0,
        })
      }
    }

    for (const [key, activity] of listeningCounts) {
      const artist = preferences.get(key)

      const score = Math.min(activity.listens, 5) * 0.6 + Math.min(activity.completed, 3) * 0.5

      if (artist) {
        artist.score += score
      } else {
        preferences.set(key, {
          name: activity.name,
          score,
        })
      }
    }

    const preferredArtists = [...preferences.values()].sort((a, b) => b.score - a.score).slice(0, 8)

    if (preferredArtists.length === 0) {
      return {
        tracks: [],
        refreshedAt: null,
        nextRefreshAt: null,
      }
    }

    const refreshToken = randomUUID()
    const refreshLockUntil = new Date(now.getTime() + 60_000)

    const claim = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtext(${userId}))::text
      `

      const collection = await tx.recommendationCollection.findUnique({
        where: { userId },
      })

      if (collection?.nextRefreshAt && collection.nextRefreshAt > new Date()) {
        const parsedTracks = trackCollectionSchema.safeParse(collection.tracks)

        if (parsedTracks.success) {
          return {
            type: 'cached' as const,
            response: {
              tracks: parsedTracks.data,
              refreshedAt: collection.refreshedAt?.toISOString() ?? null,
              nextRefreshAt: collection.nextRefreshAt.toISOString(),
            },
          }
        }
      }

      if (collection?.refreshLockUntil && collection.refreshLockUntil > new Date()) {
        const parsedTracks = trackCollectionSchema.safeParse(collection.tracks)

        if (parsedTracks.success && collection.refreshedAt) {
          return {
            type: 'cached' as const,
            response: {
              tracks: parsedTracks.data,
              refreshedAt: collection.refreshedAt.toISOString(),
              nextRefreshAt: collection.nextRefreshAt?.toISOString() ?? null,
            },
          }
        }

        return { type: 'locked' as const }
      }

      await tx.recommendationCollection.upsert({
        where: { userId },
        create: {
          userId,
          tracks: [],
          refreshToken,
          refreshLockUntil,
        },
        update: {
          refreshToken,
          refreshLockUntil,
        },
      })

      return { type: 'claimed' as const }
    })

    if (claim.type === 'cached') {
      return {
        ...claim.response,
        tracks: await this.filterExplicitTracks(userId, claim.response.tracks),
      }
    }

    if (claim.type === 'locked') {
      throw new HttpException(
        {
          status: 'refreshing',
          retryAfter: 2,
        },
        HttpStatus.ACCEPTED,
      )
    }

    try {
      const matchedArtists = await Promise.all(
        preferredArtists.map(async ({ name }) => {
          const result = await this.catalogService.search(name, 25, 0)

          const matches = result.artists.items.filter(
            (artist) => artist.name.trim().toLowerCase() === name.trim().toLowerCase(),
          )

          const uniqueIds = new Set(matches.map((artist) => artist.providerId))

          if (uniqueIds.size !== 1 || !matches[0]) {
            return null
          }

          return matches[0]
        }),
      )

      const artists = matchedArtists.filter((artist) => artist !== null)

      const tracksByArtist = await Promise.all(
        artists.map(async (artist) => {
          const result = await this.catalogService.getArtistTopTracks(artist.providerId, 25, 0)

          return result.items
        }),
      )

      const tracks: (typeof tracksByArtist)[number][number][] = []
      const seenTracks = new Set<string>()

      for (let index = 0; tracks.length < 25; index += 1) {
        let foundTrack = false

        for (const artistTracks of tracksByArtist) {
          const track = artistTracks[index]

          if (!track) continue

          foundTrack = true

          const key = `${track.provider}:${track.providerId}`

          if (seenTracks.has(key)) continue

          seenTracks.add(key)
          tracks.push(track)

          if (tracks.length === 25) break
        }

        if (!foundTrack) break
      }

      const refreshedAt = new Date()
      const nextRefreshAt = new Date(refreshedAt.getTime() + 7 * 24 * 60 * 60 * 1000)

      const saved = await this.prisma.recommendationCollection.updateMany({
        where: {
          userId,
          refreshToken,
          refreshLockUntil: {
            gt: new Date(),
          },
        },
        data: {
          tracks: tracks as unknown as Prisma.InputJsonValue,
          refreshedAt,
          nextRefreshAt,
          refreshToken: null,
          refreshLockUntil: null,
        },
      })

      if (saved.count === 0) {
        throw new HttpException(
          'Recommendation refresh lock expired',
          HttpStatus.SERVICE_UNAVAILABLE,
        )
      }

      return {
        tracks: await this.filterExplicitTracks(userId, tracks),
        refreshedAt: refreshedAt.toISOString(),
        nextRefreshAt: nextRefreshAt.toISOString(),
      }
    } catch (error) {
      this.logger.error(
        'Failed to refresh recommendation collection',
        error instanceof Error ? error.stack : String(error),
      )

      await this.prisma.recommendationCollection.updateMany({
        where: {
          userId,
          refreshToken,
        },
        data: {
          refreshToken: null,
          refreshLockUntil: null,
        },
      })

      const staleCollection = await this.prisma.recommendationCollection.findUnique({
        where: { userId },
      })

      if (staleCollection) {
        const parsedTracks = trackCollectionSchema.safeParse(staleCollection.tracks)

        if (parsedTracks.success && staleCollection.refreshedAt) {
          return {
            tracks: await this.filterExplicitTracks(userId, parsedTracks.data),
            refreshedAt: staleCollection.refreshedAt.toISOString(),
            nextRefreshAt: staleCollection.nextRefreshAt?.toISOString() ?? null,
          }
        }
      }

      throw error
    }
  }
}
