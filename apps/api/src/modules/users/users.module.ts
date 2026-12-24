import { forwardRef, Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module.js'
import { AvatarStorageService } from './avatar-storage.service.js'
import { PublicAvatarController } from './public-avatar.controller.js'
import { UsersController } from './users.controller.js'
import { UsersService } from './users.service.js'

@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [UsersController, PublicAvatarController],
  providers: [UsersService, AvatarStorageService],
  exports: [UsersService, AvatarStorageService],
})
export class UsersModule {}
