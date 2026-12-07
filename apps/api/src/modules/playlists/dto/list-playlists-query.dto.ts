import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, MinLength } from 'class-validator'
import { PaginationQueryDto } from '../../catalog/dto/pagination-query.dto.js'

export class ListPlaylistsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  trackId?: string
}
