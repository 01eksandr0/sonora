import { Module, forwardRef } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module.js'
import { HistoryController } from './history.controller.js'
import { HistoryService } from './history.service.js'

@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [HistoryController],
  providers: [HistoryService],
})
export class HistoryModule {}
