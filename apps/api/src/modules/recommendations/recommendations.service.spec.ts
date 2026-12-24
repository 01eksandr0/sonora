import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrackSummary } from '@music-app/shared-types'
import type { PrismaService } from '../../infrastructure/database/prisma.service.js'
import type { CatalogService } from '../catalog/catalog.service.js'
import { RecommendationsService } from './recommendations.service.js'

const createTrack = (id: string): TrackSummary => ({
  provider: 'deezer',
  providerId: id,
  title: `Track ${id}`,
  titleVersion: null,
  duration: 30,
  previewUrl: 'https://example.com/audio.mp3',
  explicit: false,
  artist: { provider: 'deezer', providerId: 'artist-1', name: 'Test Artist' },
  album: {
    provider: 'deezer',
    providerId: 'album-1',
    title: 'Test Album',
    cover: { small: 'small.jpg', medium: 'medium.jpg', large: 'large.jpg', xl: 'xl.jpg' },
  },
})

describe('RecommendationsService', () => {
  let service: RecommendationsService

  const tx = {
    $queryRaw: vi.fn(),
    recommendationCollection: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({}),
    },
  }

  const prisma = {
    tasteProfile: {
      findUnique: vi.fn(),
    },
    userSettings: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    favoriteTrack: {
      findMany: vi.fn(),
    },
    listeningHistory: {
      findMany: vi.fn(),
    },
    recommendationCollection: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  }

  const catalogService = {
    search: vi.fn(),
    getArtistTopTracks: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()

    prisma.tasteProfile.findUnique.mockResolvedValue({
      artists: [{ artistName: 'Onboarding Artist', weight: 1 }],
    })
    prisma.userSettings.findUnique.mockResolvedValue(null)
    prisma.favoriteTrack.findMany.mockResolvedValue([])
    prisma.listeningHistory.findMany.mockResolvedValue([])
    prisma.recommendationCollection.findUnique.mockResolvedValue(null)
    prisma.recommendationCollection.updateMany.mockResolvedValue({ count: 1 })

    tx.recommendationCollection.findUnique.mockResolvedValue(null)

    prisma.$transaction.mockImplementation((callback) => {
      return Promise.resolve((callback as (transaction: typeof tx) => Promise<unknown>)(tx))
    })
    catalogService.search.mockImplementation((name: string) => ({
      artists: {
        items: [{ providerId: `id-${name}`, name }],
      },
    }))

    catalogService.getArtistTopTracks.mockResolvedValue({
      items: [createTrack('1'), createTrack('2')],
    })

    service = new RecommendationsService(
      prisma as unknown as PrismaService,
      catalogService as unknown as CatalogService,
    )
  })

  it('uses onboarding artists as the initial recommendation source', async () => {
    const result = await service.getCollection('user-1')

    expect(catalogService.search).toHaveBeenCalledWith('Onboarding Artist', 25, 0)
    expect(result.tracks).toHaveLength(2)
  })

  it('prioritizes artists from favorite tracks', async () => {
    prisma.favoriteTrack.findMany.mockResolvedValue([{ artistName: 'Liked Artist' }])

    await service.getCollection('user-1')

    expect(catalogService.search.mock.calls[0]?.[0]).toBe('Liked Artist')
  })

  it('includes artists from meaningful listening history', async () => {
    prisma.listeningHistory.findMany.mockResolvedValue([
      {
        artistName: 'Listened Artist',
        listenedSeconds: 25,
        completed: true,
      },
    ])

    await service.getCollection('user-1')

    expect(catalogService.search).toHaveBeenCalledWith('Listened Artist', 25, 0)
  })

  it('ignores listening history shorter than 10 seconds', async () => {
    prisma.listeningHistory.findMany.mockResolvedValue([
      {
        artistName: 'Short Listen Artist',
        listenedSeconds: 5,
        completed: false,
      },
    ])

    await service.getCollection('user-1')

    expect(catalogService.search).not.toHaveBeenCalledWith('Short Listen Artist', 25, 0)
  })

  it('returns no tracks when there are no artist preferences or activity', async () => {
    prisma.tasteProfile.findUnique.mockResolvedValue(null)

    const result = await service.getCollection('user-1')

    expect(result.tracks).toEqual([])
    expect(catalogService.search).not.toHaveBeenCalled()
  })

  it('limits the recommendation collection to 25 unique tracks', async () => {
    catalogService.getArtistTopTracks.mockResolvedValue({
      items: Array.from({ length: 30 }, (_, index) => createTrack(String(index))),
    })

    const result = await service.getCollection('user-1')

    expect(result.tracks).toHaveLength(25)
    expect(new Set(result.tracks.map((track) => track.providerId)).size).toBe(25)
  })

  it('removes duplicate tracks collected from different artists', async () => {
    prisma.favoriteTrack.findMany.mockResolvedValue([{ artistName: 'Second Artist' }])

    catalogService.getArtistTopTracks
      .mockResolvedValueOnce({
        items: [createTrack('same-track'), createTrack('first-only')],
      })
      .mockResolvedValueOnce({
        items: [createTrack('same-track'), createTrack('second-only')],
      })

    const result = await service.getCollection('user-1')

    expect(result.tracks.map((track) => track.providerId)).toEqual(
      ['same-track', 'same-track', 'first-only', 'second-only'].filter(
        (id, index, ids) => ids.indexOf(id) === index,
      ),
    )
  })

  it('filters explicit tracks when hideExplicitTracks is enabled', async () => {
    prisma.userSettings.findUnique.mockResolvedValue({ hideExplicitTracks: true })
    catalogService.getArtistTopTracks.mockResolvedValue({
      items: [createTrack('clean'), { ...createTrack('explicit'), explicit: true }],
    })

    const result = await service.getCollection('user-1')

    expect(result.tracks.map((track) => track.providerId)).toEqual(['clean'])
  })
})
