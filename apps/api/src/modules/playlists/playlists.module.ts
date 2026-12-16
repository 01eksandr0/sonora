import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module.js'
import { CatalogModule } from '../catalog/catalog.module.js'
import { PlaylistsController } from './playlists.controller.js'
import { PlaylistsService } from './playlists.service.js'

@Module({
  imports: [AuthModule, CatalogModule],
  controllers: [PlaylistsController],
  providers: [PlaylistsService],
  exports: [PlaylistsService],
})
export class PlaylistsModule {}
