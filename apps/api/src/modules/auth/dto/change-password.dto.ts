import { ApiProperty } from '@nestjs/swagger'
import { IsString, MaxLength, MinLength } from 'class-validator'

export class ChangePasswordDto {
  @ApiProperty({
    example: 'currentPassword123',
    description: 'Current account password',
  })
  @IsString()
  @MinLength(1, { message: 'Current password is required' })
  currentPassword!: string

  @ApiProperty({
    example: 'newPassword123',
    description: 'New password (8–100 characters)',
    minLength: 8,
    maxLength: 100,
  })
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters long' })
  @MaxLength(100, { message: 'New password cannot exceed 100 characters' })
  newPassword!: string
}
