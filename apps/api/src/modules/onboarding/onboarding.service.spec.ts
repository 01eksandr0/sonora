import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { OnboardingService } from './onboarding.service.js'

describe('OnboardingService', () => {
  let service: OnboardingService
  const tx = {
    tasteProfile: { upsert: vi.fn() },
    tasteGenrePreference: { deleteMany: vi.fn(), createMany: vi.fn() },
    tasteArtistPreference: { deleteMany: vi.fn(), createMany: vi.fn() },
    recommendationCollection: { updateMany: vi.fn() },
    user: { update: vi.fn() },
  }
  const prisma = {
    tasteProfile: { findUnique: vi.fn() },
    $transaction: vi.fn((cb: (transaction: typeof tx) => Promise<unknown>) => cb(tx)),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    service = new OnboardingService(prisma as unknown as PrismaService)
  })

  it('returns empty preferences when taste profile does not exist', async () => {
    prisma.tasteProfile.findUnique.mockResolvedValue(null)

    const result = await service.getPreferences('user-1')

    expect(result).toEqual({ genres: [], artists: [], moods: [] })
  })

  it('returns onboarding genres, artists and moods', async () => {
    prisma.tasteProfile.findUnique.mockResolvedValue({
      moods: ['Chill'],
      genres: [{ genre: 'Rock' }],
      artists: [{ artistName: 'Radiohead' }],
    })

    const result = await service.getPreferences('user-1')

    expect(result).toEqual({ genres: ['Rock'], artists: ['Radiohead'], moods: ['Chill'] })
  })

  it('replaces only ONBOARDING signals, uses skipDuplicates, and invalidates recommendations', async () => {
    tx.tasteProfile.upsert.mockResolvedValue({ id: 'profile-1' })

    await service.complete('user-1', {
      genres: ['Rock'],
      artists: ['Radiohead'],
      moods: ['Relaxed'],
    })

    expect(tx.tasteGenrePreference.deleteMany).toHaveBeenCalledWith({
      where: { profileId: 'profile-1', source: 'ONBOARDING' },
    })
    expect(tx.tasteArtistPreference.deleteMany).toHaveBeenCalledWith({
      where: { profileId: 'profile-1', source: 'ONBOARDING' },
    })
    expect(tx.tasteGenrePreference.createMany).toHaveBeenCalledWith({
      data: [{ profileId: 'profile-1', genre: 'Rock', weight: 1, source: 'ONBOARDING' }],
      skipDuplicates: true,
    })
    expect(tx.tasteArtistPreference.createMany).toHaveBeenCalledWith({
      data: [{ profileId: 'profile-1', artistName: 'Radiohead', weight: 1, source: 'ONBOARDING' }],
      skipDuplicates: true,
    })
    expect(tx.recommendationCollection.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { nextRefreshAt: null, refreshToken: null, refreshLockUntil: null },
    })
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { onboardingCompleted: true },
    })
  })
})
