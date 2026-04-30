import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigModule } from '@nestjs/config';
import { PluginService } from './plugin.service';
import { PluginVersionService } from './plugin-version.service';
import { PluginHealthMonitorService } from './plugin-health-monitor.service';
import { PluginStateService } from './services/plugin-state.service';
import { PluginEventService } from './services/plugin-event.service';
import { PluginSyncService } from './services/plugin-sync.service';
import { PluginCrudService } from './services/plugin-crud.service';
import { PluginHotReloadService } from './services/plugin-hot-reload.service';
import { PluginFileWatcher } from './services/plugin-file-watcher.service';
import { PluginBatchService } from './services/plugin-batch.service';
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
  providers: [
    PluginService,
    PluginVersionService,
    PluginHealthMonitorService,
    PluginStateService,
    PluginEventService,
    PluginSyncService,
    PluginCrudService,
    PluginHotReloadService,
    PluginFileWatcher,
    PluginBatchService,
  ],
  exports: [
    PluginService,
    PluginVersionService,
    PluginHealthMonitorService,
    PluginStateService,
    PluginEventService,
    PluginSyncService,
    PluginCrudService,
    PluginHotReloadService,
    PluginFileWatcher,
    PluginBatchService,
  ],
})
export class PluginModule {}
