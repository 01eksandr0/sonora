import { ApiProperty } from '@nestjs/swagger'
import { IsString, MinLength } from 'class-validator'

export class AddPlaylistTrackDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(1)
  trackId!: string
}
