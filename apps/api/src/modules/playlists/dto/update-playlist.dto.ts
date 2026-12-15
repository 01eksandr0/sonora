import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, TransformFnParams } from 'class-transformer'
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class UpdatePlaylistDto {
  @ApiPropertyOptional({ example: 'My favorites' })
  @IsOptional()
  @Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  title?: string

  @ApiPropertyOptional({ example: 'My favorite tracks' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean
}
