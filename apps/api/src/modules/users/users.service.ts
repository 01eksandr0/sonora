import { Injectable } from '@nestjs/common'
import type {
  UpdateProfileRequest,
  UserSettings,
  UpdateUserSettingsRequest,
  UserWithProfile,
} from '@music-app/shared-types'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import type { User, UserProfile } from '../../generated/prisma/client.js'
import { CacheService } from '../../infrastructure/cache/cache.service.js'

export type UserWithProfileEntity = User & { profile: UserProfile | null }

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async findByEmail(email: string): Promise<UserWithProfileEntity | null> {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { profile: true },
    })
  }

  async findById(id: string): Promise<UserWithProfileEntity | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: { profile: true },
    })
  }

  async create(data: {
    email: string
    passwordHash: string
    displayName?: string
  }): Promise<UserWithProfileEntity> {
    const normalizedEmail = data.email.toLowerCase().trim()

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash: data.passwordHash,
          profile: {
            create: {
              displayName: data.displayName?.trim() || null,
            },
          },
        },
        include: { profile: true },
      })

      return user
    })
  }

  toResponseDto(user: UserWithProfileEntity): UserWithProfile {
    return {
      id: user.id,
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      profile: user.profile
        ? {
            id: user.profile.id,
            userId: user.profile.userId,
            displayName: user.profile.displayName,
            avatarUrl: user.profile.avatarUrl,
            createdAt: user.profile.createdAt.toISOString(),
            updatedAt: user.profile.updatedAt.toISOString(),
          }
        : null,
    }
  }
  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    })
  }

  async updateProfile(userId: string, data: UpdateProfileRequest): Promise<UserWithProfileEntity> {
    const displayName = data.displayName?.trim() || null

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        profile: {
          upsert: {
            create: {
              displayName,
              avatarUrl: null,
            },
            update: {
              displayName,
            },
          },
        },
      },
      include: { profile: true },
    })
  }

  async updateAvatar(userId: string, avatarUrl: string | null): Promise<UserWithProfileEntity> {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        profile: {
          upsert: {
            create: {
              avatarUrl,
            },
            update: {
              avatarUrl,
            },
          },
        },
      },
      include: { profile: true },
    })
  }

  async getSettings(userId: string): Promise<UserSettings> {
    const settings = await this.prisma.userSettings.upsert({
      where: { userId },
      create: { userId },
      update: {},
    })

    return {
      defaultPlaylistIsPublic: settings.defaultPlaylistIsPublic,
      autoplaySimilarTracks: settings.autoplaySimilarTracks,
      hideExplicitTracks: settings.hideExplicitTracks,
      createdAt: settings.createdAt.toISOString(),
      updatedAt: settings.updatedAt.toISOString(),
    }
  }

  async updateSettings(userId: string, data: UpdateUserSettingsRequest): Promise<UserSettings> {
    const settings = await this.prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
      },
      update: data,
    })

    return {
      defaultPlaylistIsPublic: settings.defaultPlaylistIsPublic,
      autoplaySimilarTracks: settings.autoplaySimilarTracks,
      hideExplicitTracks: settings.hideExplicitTracks,
      createdAt: settings.createdAt.toISOString(),
      updatedAt: settings.updatedAt.toISOString(),
    }
  }
  async deleteAccount(userId: string): Promise<void> {
    const sessionsKey = `user:sessions:${userId}`
    const tokenIds = await this.cache.smembers(sessionsKey)

    await this.prisma.$transaction(async (tx) => {
      await tx.user.delete({
        where: { id: userId },
      })
    })

    const sessionKeys = tokenIds.map((tokenId) => `session:${userId}:${tokenId}`)

    await this.cache.delMany([...sessionKeys, sessionsKey, `player:session:${userId}`])
  }
}
