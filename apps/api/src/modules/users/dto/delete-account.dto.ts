import { ApiProperty } from '@nestjs/swagger'
import { IsString, MinLength } from 'class-validator'

export class DeleteAccountDto {
  @ApiProperty({
    example: 'currentPassword123',
    description: 'Current account password for confirmation',
  })
  @IsString()
  @MinLength(1)
  password!: string
}
