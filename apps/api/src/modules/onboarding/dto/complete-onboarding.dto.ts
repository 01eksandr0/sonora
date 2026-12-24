import { ApiProperty } from '@nestjs/swagger'
import { Transform, type TransformFnParams } from 'class-transformer'
import { ArrayNotEmpty, ArrayUnique, IsArray, IsString, MinLength } from 'class-validator'

const trimArrayStrings = ({ value }: TransformFnParams): unknown => {
  if (!Array.isArray(value)) {
    return value
  }

  return value.map((item: unknown) => (typeof item === 'string' ? item.trim() : item))
}

export class CompleteOnboardingDto {
  @ApiProperty({ example: ['Rock', 'Electronic'], type: [String] })
  @Transform(trimArrayStrings)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  genres!: string[]

  @ApiProperty({ example: ['Radiohead', 'Björk'], type: [String] })
  @Transform(trimArrayStrings)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  artists!: string[]

  @ApiProperty({ example: ['Relaxed', 'Focused'], type: [String] })
  @Transform(trimArrayStrings)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  moods!: string[]
}
