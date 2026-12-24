import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional } from 'class-validator'

export class UpdateUserSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  defaultPlaylistIsPublic?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoplaySimilarTracks?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hideExplicitTracks?: boolean
}
