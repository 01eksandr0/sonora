import { Test, type TestingModule } from '@nestjs/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PrismaService } from '../../infrastructure/database/prisma.service.js'
import { CacheService } from '../../infrastructure/cache/cache.service.js'
import { UsersService } from './users.service.js'

describe('UsersService', () => {
  let service: UsersService
  let prismaMock: {
    user: {
      findUnique: ReturnType<typeof vi.fn>
      create: ReturnType<typeof vi.fn>
      update: ReturnType<typeof vi.fn>
      delete: ReturnType<typeof vi.fn>
    }
    userSettings: {
      upsert: ReturnType<typeof vi.fn>
    }
    $transaction: ReturnType<typeof vi.fn>
  }
  let cacheMock: {
    smembers: ReturnType<typeof vi.fn>
    delMany: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      userSettings: {
        upsert: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (tx: typeof prismaMock) => Promise<unknown>) =>
        cb(prismaMock),
      ),
    }

    cacheMock = {
      smembers: vi.fn(),
      delMany: vi.fn(),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: CacheService, useValue: cacheMock },
      ],
    }).compile()

    service = module.get<UsersService>(UsersService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })

  it('finds user by email with normalized lowercase', async () => {
    const mockUser = {
      id: 'uuid-1',
      email: 'user@example.com',
      passwordHash: 'hash',
      onboardingCompleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      profile: null,
    }
    prismaMock.user.findUnique.mockResolvedValue(mockUser)

    const result = await service.findByEmail('  USER@EXAMPLE.COM ')
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@example.com' },
      include: { profile: true },
    })
    expect(result).toEqual(mockUser)
  })

  it('finds user by id', async () => {
    const mockUser = {
      id: 'uuid-1',
      email: 'user@example.com',
      passwordHash: 'hash',
      onboardingCompleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      profile: null,
    }
    prismaMock.user.findUnique.mockResolvedValue(mockUser)

    const result = await service.findById('uuid-1')
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'uuid-1' },
      include: { profile: true },
    })
    expect(result).toEqual(mockUser)
  })

  it('creates user with profile', async () => {
    const now = new Date()
    const mockCreated = {
      id: 'uuid-1',
      email: 'new@example.com',
      passwordHash: 'hash',
      onboardingCompleted: false,
      createdAt: now,
      updatedAt: now,
      profile: {
        id: 'prof-1',
        userId: 'uuid-1',
        displayName: 'Alex',
        avatarUrl: null,
        createdAt: now,
        updatedAt: now,
      },
    }
    prismaMock.user.create.mockResolvedValue(mockCreated)

    const result = await service.create({
      email: 'New@Example.com',
      passwordHash: 'hash',
      displayName: 'Alex',
    })

    expect(result).toEqual(mockCreated)
    const dto = service.toResponseDto(result)
    expect(dto.id).toBe('uuid-1')
    expect(dto.email).toBe('new@example.com')
    expect(dto.profile?.displayName).toBe('Alex')
    expect((dto as unknown as Record<string, unknown>).passwordHash).toBeUndefined()
  })

  it('updates profile displayName without changing avatarUrl', async () => {
    const now = new Date()
    prismaMock.user.update.mockResolvedValue({
      id: 'uuid-1',
      email: 'user@example.com',
      passwordHash: 'hash',
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
      profile: {
        id: 'prof-1',
        userId: 'uuid-1',
        displayName: 'Oksana',
        avatarUrl: 'https://example.com/avatar.jpg',
        createdAt: now,
        updatedAt: now,
      },
    })

    await service.updateProfile('uuid-1', { displayName: '  Oksana  ' })

    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'uuid-1' },
      data: {
        profile: {
          upsert: {
            create: { displayName: 'Oksana', avatarUrl: null },
            update: { displayName: 'Oksana' },
          },
        },
      },
      include: { profile: true },
    })
  })

  it('gets and updates user settings via upsert', async () => {
    const now = new Date()
    prismaMock.userSettings.upsert.mockResolvedValue({
      id: 'settings-1',
      userId: 'uuid-1',
      defaultPlaylistIsPublic: true,
      autoplaySimilarTracks: false,
      hideExplicitTracks: true,
      createdAt: now,
      updatedAt: now,
    })

    const settings = await service.updateSettings('uuid-1', {
      defaultPlaylistIsPublic: true,
      autoplaySimilarTracks: false,
      hideExplicitTracks: true,
    })

    expect(settings).toEqual({
      defaultPlaylistIsPublic: true,
      autoplaySimilarTracks: false,
      hideExplicitTracks: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    })
  })
  it('gets user settings and creates defaults when missing', async () => {
    const now = new Date()

    prismaMock.userSettings.upsert.mockResolvedValue({
      id: 'settings-1',
      userId: 'uuid-1',
      defaultPlaylistIsPublic: false,
      autoplaySimilarTracks: true,
      hideExplicitTracks: false,
      createdAt: now,
      updatedAt: now,
    })

    const settings = await service.getSettings('uuid-1')

    expect(prismaMock.userSettings.upsert).toHaveBeenCalledWith({
      where: { userId: 'uuid-1' },
      create: { userId: 'uuid-1' },
      update: {},
    })

    expect(settings).toEqual({
      defaultPlaylistIsPublic: false,
      autoplaySimilarTracks: true,
      hideExplicitTracks: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    })
  })
  it('updates only provided user settings fields', async () => {
    const now = new Date()

    prismaMock.userSettings.upsert.mockResolvedValue({
      id: 'settings-1',
      userId: 'uuid-1',
      defaultPlaylistIsPublic: false,
      autoplaySimilarTracks: true,
      hideExplicitTracks: true,
      createdAt: now,
      updatedAt: now,
    })

    await service.updateSettings('uuid-1', {
      hideExplicitTracks: true,
    })

    expect(prismaMock.userSettings.upsert).toHaveBeenCalledWith({
      where: { userId: 'uuid-1' },
      create: {
        userId: 'uuid-1',
        hideExplicitTracks: true,
      },
      update: {
        hideExplicitTracks: true,
      },
    })
  })

  it('deletes account and clears redis sessions and player state', async () => {
    cacheMock.smembers.mockResolvedValue(['sid-1', 'sid-2'])
    prismaMock.user.delete.mockResolvedValue({ id: 'uuid-1' })

    await service.deleteAccount('uuid-1')

    expect(prismaMock.user.delete).toHaveBeenCalledWith({ where: { id: 'uuid-1' } })
    expect(cacheMock.delMany).toHaveBeenCalledWith([
      'session:uuid-1:sid-1',
      'session:uuid-1:sid-2',
      'user:sessions:uuid-1',
      'player:session:uuid-1',
    ])
  })
})
