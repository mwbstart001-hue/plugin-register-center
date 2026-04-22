import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PluginService } from './plugin.service';
import { PluginVersionService } from './plugin-version.service';
import { PluginController } from './plugin.controller';
import { PluginVersionController } from './plugin-version.controller';
import { Plugin, PluginVersion } from '../entities';
import { WebSocketModule } from '../../modules/websocket/websocket.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Plugin, PluginVersion]),
    WebSocketModule,
  ],
  controllers: [PluginController, PluginVersionController],
  providers: [PluginService, PluginVersionService],
  exports: [PluginService, PluginVersionService],
})
export class PluginModule {}
