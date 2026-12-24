import { Controller, Get, Header, Param, Res } from '@nestjs/common'
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { AvatarStorageService } from './avatar-storage.service.js'

@ApiTags('avatars')
@Controller('users/profile/avatar')
export class PublicAvatarController {
  constructor(private readonly avatarStorage: AvatarStorageService) {}

  @Get(':filename')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @ApiOperation({ summary: 'Get public user avatar' })
  @ApiOkResponse({ description: 'Avatar image retrieved successfully' })
  @ApiNotFoundResponse({ description: 'Avatar not found' })
  async getAvatar(@Param('filename') filename: string, @Res() res: Response): Promise<void> {
    const { buffer, mime } = await this.avatarStorage.read(filename)

    res.type(mime).send(buffer)
  }
}
