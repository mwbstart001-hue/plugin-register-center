import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigModule } from '@nestjs/config';
import { PluginService } from './plugin.service';
import { PluginVersionService } from './plugin-version.service';
import { PluginHealthMonitorService } from './plugin-health-monitor.service';
import { PluginController } from './plugin.controller';
import { PluginVersionController } from './plugin-version.controller';
import { Plugin, PluginVersion } from '../entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([Plugin, PluginVersion]),
    EventEmitterModule,
    ConfigModule,
  ],
  controllers: [PluginController, PluginVersionController],
  providers: [PluginService, PluginVersionService, PluginHealthMonitorService],
  exports: [PluginService, PluginVersionService, PluginHealthMonitorService],
})
export class PluginModule {}
