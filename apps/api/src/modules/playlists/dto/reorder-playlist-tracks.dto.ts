import { ApiProperty } from '@nestjs/swagger'
import { ArrayNotEmpty, ArrayUnique, IsArray, IsString, MinLength } from 'class-validator'

export class ReorderPlaylistTracksDto {
  @ApiProperty({ example: ['123456', '789012'], type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  trackIds!: string[]
}
