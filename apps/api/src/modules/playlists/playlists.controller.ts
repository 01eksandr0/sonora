import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { CurrentUser } from '../../common/decorators/current-user.decorator.js'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js'
import type { UserWithProfileEntity } from '../users/users.service.js'
import { AddPlaylistTrackDto } from './dto/add-playlist-track.dto.js'
import { CreatePlaylistDto } from './dto/create-playlist.dto.js'
import { ListPlaylistsQueryDto } from './dto/list-playlists-query.dto.js'
import { ReorderPlaylistTracksDto } from './dto/reorder-playlist-tracks.dto.js'
import { UpdatePlaylistDto } from './dto/update-playlist.dto.js'
import { PlaylistsService } from './playlists.service.js'

@ApiTags('Playlists')
@ApiBearerAuth()
@Controller('playlists')
@UseGuards(JwtAuthGuard)
export class PlaylistsController {
  constructor(private readonly playlistsService: PlaylistsService) {}

  @Get()
  @ApiOperation({ summary: 'Get user playlists' })
  getPlaylists(@CurrentUser() user: UserWithProfileEntity, @Query() query: ListPlaylistsQueryDto) {
    return this.playlistsService.getPlaylists(user.id, query.limit, query.offset, query.trackId)
  }

  @Post()
  @ApiOperation({ summary: 'Create playlist' })
  createPlaylist(@CurrentUser() user: UserWithProfileEntity, @Body() dto: CreatePlaylistDto) {
    return this.playlistsService.createPlaylist(user.id, dto)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get playlist details' })
  getPlaylistById(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.playlistsService.getPlaylistById(id, user.id)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update playlist' })
  updatePlaylist(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlaylistDto,
  ) {
    return this.playlistsService.updatePlaylist(id, user.id, dto)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete playlist' })
  deletePlaylist(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.playlistsService.deletePlaylist(id, user.id)
  }

  @Post(':id/tracks')
  @ApiOperation({ summary: 'Add track to playlist' })
  addTrack(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddPlaylistTrackDto,
  ) {
    return this.playlistsService.addTrack(id, user.id, dto.trackId)
  }

  @Delete(':id/tracks/:trackId')
  @ApiOperation({ summary: 'Remove track from playlist' })
  removeTrack(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('trackId') trackId: string,
  ) {
    return this.playlistsService.removeTrack(id, user.id, trackId)
  }

  @Patch(':id/tracks/reorder')
  @ApiOperation({ summary: 'Reorder playlist tracks' })
  reorderTracks(
    @CurrentUser() user: UserWithProfileEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderPlaylistTracksDto,
  ) {
    return this.playlistsService.reorderTracks(id, user.id, dto.trackIds)
  }
}
