import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'

@Injectable()
export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async clearHistory(userId: string): Promise<{ success: boolean }> {
    await this.prisma.$transaction(async (tx) => {
      await tx.listeningHistory.deleteMany({
        where: { userId },
      })

      await tx.recommendationCollection.updateMany({
        where: { userId },
        data: {
          nextRefreshAt: null,
          refreshToken: null,
          refreshLockUntil: null,
        },
      })
    })

    return { success: true }
  }
}
