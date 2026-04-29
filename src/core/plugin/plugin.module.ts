import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PluginService } from './plugin.service';
import { PluginVersionService } from './plugin-version.service';
import { PluginController } from './plugin.controller';
import { PluginVersionController } from './plugin-version.controller';
import { Plugin, PluginVersion } from '../entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([Plugin, PluginVersion]),
    EventEmitterModule,
  ],
  controllers: [PluginController, PluginVersionController],
  providers: [PluginService, PluginVersionService],
  exports: [PluginService, PluginVersionService],
})
export class PluginModule {}
