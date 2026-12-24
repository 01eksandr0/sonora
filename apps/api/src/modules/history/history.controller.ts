import { Controller, Delete, HttpCode, HttpStatus, UseGuards } from '@nestjs/common'
import { ApiCookieAuth, ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { CurrentUser } from '../../common/decorators/current-user.decorator.js'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js'
import type { UserWithProfileEntity } from '../users/users.service.js'
import { HistoryService } from './history.service.js'

@ApiTags('history')
@Controller('history')
@UseGuards(JwtAuthGuard)
@ApiCookieAuth('access_token')
@ApiBearerAuth()
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear current user listening history' })
  @ApiOkResponse({ description: 'Listening history cleared successfully' })
  clearHistory(@CurrentUser() user: UserWithProfileEntity) {
    return this.historyService.clearHistory(user.id)
  }
}
