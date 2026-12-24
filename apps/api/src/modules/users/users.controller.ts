import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Response } from 'express'
import { memoryStorage } from 'multer'
import type { UserWithProfile, UserSettings } from '@music-app/shared-types'
import { CurrentUser } from '../../common/decorators/current-user.decorator.js'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js'
import { AuthService } from '../auth/auth.service.js'
import { AvatarStorageService } from './avatar-storage.service.js'
import { DeleteAccountDto } from './dto/delete-account.dto.js'
import { UpdateProfileDto } from './dto/update-profile.dto.js'
import { UpdateUserSettingsDto } from './dto/update-user-settings.dto.js'
import { UsersService, type UserWithProfileEntity } from './users.service.js'

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiCookieAuth('access_token')
@ApiBearerAuth()
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly avatarStorage: AvatarStorageService,
  ) {}

  @Get('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get current user settings' })
  @ApiOkResponse({ description: 'User settings retrieved successfully' })
  getSettings(@CurrentUser() user: UserWithProfileEntity): Promise<UserSettings> {
    return this.usersService.getSettings(user.id)
  }

  @Patch('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current user settings' })
  @ApiOkResponse({ description: 'User settings updated successfully' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  updateSettings(
    @CurrentUser() user: UserWithProfileEntity,
    @Body() dto: UpdateUserSettingsDto,
  ): Promise<UserSettings> {
    return this.usersService.updateSettings(user.id, dto)
  }

  @Patch('profile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current user profile' })
  @ApiOkResponse({ description: 'Profile updated successfully' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async updateProfile(
    @CurrentUser() user: UserWithProfileEntity,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserWithProfile> {
    const updatedUser = await this.usersService.updateProfile(user.id, dto)

    return this.usersService.toResponseDto(updatedUser)
  }

  @Post('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Upload current user avatar' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'Avatar uploaded successfully' })
  @ApiBadRequestResponse({ description: 'Invalid avatar file' })
  async uploadAvatar(
    @CurrentUser() user: UserWithProfileEntity,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UserWithProfile> {
    if (!file) {
      throw new BadRequestException('Avatar file is required.')
    }

    const filename = await this.avatarStorage.save(file.buffer)
    const avatarUrl = `/api/users/profile/avatar/${filename}`

    let updatedUser: UserWithProfileEntity

    try {
      updatedUser = await this.usersService.updateAvatar(user.id, avatarUrl)
    } catch (error) {
      await this.avatarStorage.remove(filename)
      throw error
    }

    const oldAvatarUrl = user.profile?.avatarUrl

    if (oldAvatarUrl?.startsWith('/api/users/profile/avatar/')) {
      const oldFilename = oldAvatarUrl.split('/').pop()

      if (oldFilename && oldFilename !== filename) {
        try {
          await this.avatarStorage.remove(oldFilename)
        } catch {
          // Keep the successfully uploaded avatar even if cleanup fails.
        }
      }
    }

    return this.usersService.toResponseDto(updatedUser)
  }

  @Delete('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete current user avatar' })
  @ApiOkResponse({ description: 'Avatar deleted successfully' })
  async deleteAvatar(@CurrentUser() user: UserWithProfileEntity): Promise<UserWithProfile> {
    const oldAvatarUrl = user.profile?.avatarUrl

    const updatedUser = await this.usersService.updateAvatar(user.id, null)

    if (oldAvatarUrl?.startsWith('/api/users/profile/avatar/')) {
      const oldFilename = oldAvatarUrl.split('/').pop()

      if (oldFilename) {
        try {
          await this.avatarStorage.remove(oldFilename)
        } catch {
          // The avatar URL is already removed from the database.
        }
      }
    }

    return this.usersService.toResponseDto(updatedUser)
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete current user account' })
  @ApiOkResponse({ description: 'Account deleted successfully' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Invalid password or authentication required' })
  async deleteAccount(
    @CurrentUser() user: UserWithProfileEntity,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean }> {
    const isValid = await this.authService.verifyPassword(user.passwordHash, dto.password)

    if (!isValid) {
      throw new UnauthorizedException('Invalid password')
    }

    const oldAvatarUrl = user.profile?.avatarUrl

    await this.usersService.deleteAccount(user.id)

    if (oldAvatarUrl?.startsWith('/api/users/profile/avatar/')) {
      const oldFilename = oldAvatarUrl.split('/').pop()

      if (oldFilename) {
        try {
          await this.avatarStorage.remove(oldFilename)
        } catch {
          // Account is already deleted; file cleanup must not undo that.
        }
      }
    }

    this.authService.clearAuthCookies(res)

    return { success: true }
  }
}
