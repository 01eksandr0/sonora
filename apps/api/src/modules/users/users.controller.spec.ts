import { UnauthorizedException } from '@nestjs/common'
import { Test, type TestingModule } from '@nestjs/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js'
import { AuthService } from '../auth/auth.service.js'
import { AvatarStorageService } from './avatar-storage.service.js'
import { UsersController } from './users.controller.js'
import { UsersService } from './users.service.js'

describe('UsersController', () => {
  let controller: UsersController

  const usersServiceMock = {
    deleteAccount: vi.fn(),
    updateAvatar: vi.fn(),
    toResponseDto: vi.fn((user: unknown) => user),
  }

  const avatarStorageMock = {
    save: vi.fn(),
    read: vi.fn(),
    remove: vi.fn(),
  }

  const authServiceMock = {
    verifyPassword: vi.fn(),
    clearAuthCookies: vi.fn(),
  }

  beforeEach(async () => {
    vi.clearAllMocks()

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersServiceMock },
        { provide: AuthService, useValue: authServiceMock },
        {
          provide: AvatarStorageService,
          useValue: avatarStorageMock,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile()

    controller = module.get<UsersController>(UsersController)
  })

  it('rejects account deletion when password is invalid', async () => {
    authServiceMock.verifyPassword.mockResolvedValue(false)

    const user = { id: 'uuid-1', passwordHash: 'hash' }
    const response = {}

    await expect(
      controller.deleteAccount(user as never, { password: 'wrong' }, response as never),
    ).rejects.toThrow(UnauthorizedException)

    expect(usersServiceMock.deleteAccount).not.toHaveBeenCalled()
    expect(authServiceMock.clearAuthCookies).not.toHaveBeenCalled()
  })

  it('deletes account and clears cookies when password is valid', async () => {
    authServiceMock.verifyPassword.mockResolvedValue(true)
    usersServiceMock.deleteAccount.mockResolvedValue(undefined)

    const user = { id: 'uuid-1', passwordHash: 'hash' }
    const response = {}

    const result = await controller.deleteAccount(
      user as never,
      { password: 'correct-password' },
      response as never,
    )

    expect(usersServiceMock.deleteAccount).toHaveBeenCalledWith('uuid-1')
    expect(authServiceMock.clearAuthCookies).toHaveBeenCalledWith(response)
    expect(result).toEqual({ success: true })
  })

  it('rejects avatar upload when no file is provided', async () => {
    await expect(controller.uploadAvatar({ id: 'uuid-1' } as never)).rejects.toThrow(
      'Avatar file is required.',
    )

    expect(avatarStorageMock.save).not.toHaveBeenCalled()
    expect(usersServiceMock.updateAvatar).not.toHaveBeenCalled()
  })

  it('uploads avatar and updates user profile', async () => {
    const user = { id: 'uuid-1', profile: { avatarUrl: null } }
    const updatedUser = {
      id: 'uuid-1',
      profile: { avatarUrl: '/api/users/profile/avatar/new.jpg' },
    }
    const file = { buffer: Buffer.from('image') } as Express.Multer.File

    avatarStorageMock.save.mockResolvedValue('new.jpg')
    usersServiceMock.updateAvatar.mockResolvedValue(updatedUser)

    const result = await controller.uploadAvatar(user as never, file)

    expect(avatarStorageMock.save).toHaveBeenCalledWith(file.buffer)
    expect(usersServiceMock.updateAvatar).toHaveBeenCalledWith(
      'uuid-1',
      '/api/users/profile/avatar/new.jpg',
    )
    expect(result).toEqual(updatedUser)
    expect(avatarStorageMock.remove).not.toHaveBeenCalled()
  })

  it('removes previous local avatar after successful upload', async () => {
    const user = {
      id: 'uuid-1',
      profile: { avatarUrl: '/api/users/profile/avatar/old.jpg' },
    }
    const updatedUser = { id: 'uuid-1' }
    const file = { buffer: Buffer.from('image') } as Express.Multer.File

    avatarStorageMock.save.mockResolvedValue('new.jpg')
    usersServiceMock.updateAvatar.mockResolvedValue(updatedUser)

    await controller.uploadAvatar(user as never, file)

    expect(avatarStorageMock.remove).toHaveBeenCalledWith('old.jpg')
  })

  it('does not remove an external avatar URL after upload', async () => {
    const user = {
      id: 'uuid-1',
      profile: { avatarUrl: 'https://example.com/avatar.jpg' },
    }
    const file = { buffer: Buffer.from('image') } as Express.Multer.File

    avatarStorageMock.save.mockResolvedValue('new.jpg')
    usersServiceMock.updateAvatar.mockResolvedValue({ id: 'uuid-1' })

    await controller.uploadAvatar(user as never, file)

    expect(avatarStorageMock.remove).not.toHaveBeenCalled()
  })

  it('removes local avatar when deleting it', async () => {
    const user = {
      id: 'uuid-1',
      profile: { avatarUrl: '/api/users/profile/avatar/old.jpg' },
    }
    const updatedUser = { id: 'uuid-1', profile: { avatarUrl: null } }

    usersServiceMock.updateAvatar.mockResolvedValue(updatedUser)

    const result = await controller.deleteAvatar(user as never)

    expect(usersServiceMock.updateAvatar).toHaveBeenCalledWith('uuid-1', null)
    expect(avatarStorageMock.remove).toHaveBeenCalledWith('old.jpg')
    expect(result).toEqual(updatedUser)
  })

  it('does not remove an external avatar URL when deleting it', async () => {
    const user = {
      id: 'uuid-1',
      profile: { avatarUrl: 'https://example.com/avatar.jpg' },
    }

    usersServiceMock.updateAvatar.mockResolvedValue({
      id: 'uuid-1',
      profile: { avatarUrl: null },
    })

    await controller.deleteAvatar(user as never)

    expect(usersServiceMock.updateAvatar).toHaveBeenCalledWith('uuid-1', null)
    expect(avatarStorageMock.remove).not.toHaveBeenCalled()
  })

  it('removes newly uploaded file when profile update fails', async () => {
    const user = { id: 'uuid-1', profile: { avatarUrl: null } }
    const file = { buffer: Buffer.from('image') } as Express.Multer.File
    const error = new Error('Database update failed')

    avatarStorageMock.save.mockResolvedValue('new.jpg')
    usersServiceMock.updateAvatar.mockRejectedValue(error)

    await expect(controller.uploadAvatar(user as never, file)).rejects.toThrow(
      'Database update failed',
    )

    expect(avatarStorageMock.remove).toHaveBeenCalledWith('new.jpg')
  })
})
