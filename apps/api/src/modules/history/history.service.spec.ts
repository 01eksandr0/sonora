import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { HistoryService } from './history.service.js'

describe('HistoryService', () => {
  let service: HistoryService
  const tx = {
    listeningHistory: { deleteMany: vi.fn() },
    recommendationCollection: { updateMany: vi.fn() },
  }
  const prisma = {
    $transaction: vi.fn((cb: (transaction: typeof tx) => Promise<unknown>) => cb(tx)),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    service = new HistoryService(prisma as unknown as PrismaService)
  })

  it('clears user listening history and invalidates recommendation collection', async () => {
    const result = await service.clearHistory('user-1')

    expect(tx.listeningHistory.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } })
    expect(tx.recommendationCollection.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { nextRefreshAt: null, refreshToken: null, refreshLockUntil: null },
    })
    expect(result).toEqual({ success: true })
  })
})
