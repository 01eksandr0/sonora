import { IsIn, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator'
import { Type } from 'class-transformer'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import type { PlayerContext } from '@music-app/shared-types'

const PLAYER_CONTEXT_TYPES = [
  'search',
  'artist',
  'album',
  'playlist',
  'collection',
  'favorites',
] as const

export class PlayerContextDto implements PlayerContext {
  @ApiProperty({ enum: PLAYER_CONTEXT_TYPES })
  @IsIn(PLAYER_CONTEXT_TYPES)
  @IsString()
  @IsNotEmpty()
  type!: PlayerContext['type']

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  id?: string

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  query?: string
}

export class PlayTrackDto {
  @ApiProperty({ description: 'Deezer track provider ID' })
  @IsString()
  @IsNotEmpty()
  trackId!: string

  @ApiPropertyOptional({ type: PlayerContextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerContextDto)
  context?: PlayerContextDto
}
