import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import {
  PluginConfig,
  PluginLoadResult,
  PluginUnloadResult,
  PluginReloadResult,
  PluginLoadStatusInfo,
  AllPluginsLoadStatus,
  BatchOperationResult,
} from './plugin.types';
import { PluginSyncService } from './services/plugin-sync.service';
import { PluginCrudService } from './services/plugin-crud.service';
import { PluginHotReloadService } from './services/plugin-hot-reload.service';
import { PluginFileWatcher } from './services/plugin-file-watcher.service';
import { PluginBatchService } from './services/plugin-batch.service';

@Injectable()
export class PluginService implements OnModuleInit {
  private readonly logger = new Logger(PluginService.name);

  constructor(
    private readonly syncService: PluginSyncService,
    private readonly crudService: PluginCrudService,
    private readonly hotReloadService: PluginHotReloadService,
    private readonly fileWatcher: PluginFileWatcher,
    private readonly batchService: PluginBatchService,
  ) {}

  async onModuleInit() {
    const enabledPlugins = this.crudService.getEnabledPlugins();
    this.logger.log(
      `Initialized with enabled plugins: ${enabledPlugins.join(', ')}`,
    );

    await this.syncService.syncPluginsFromConfig();
  }

  isPluginEnabled(pluginName: string): boolean {
    return this.crudService.isPluginEnabled(pluginName);
  }

  isPluginActive(pluginName: string): boolean {
    return this.crudService.isPluginActive(pluginName);
  }

  getPluginConfig(pluginName: string): PluginConfig | undefined {
    return this.crudService.getPluginConfig(pluginName);
  }

  getEnabledPlugins(): string[] {
    return this.crudService.getEnabledPlugins();
  }

  getActivePlugins(): string[] {
    return this.crudService.getActivePlugins();
  }

  getAllPluginsConfig() {
    return this.crudService.getAllPluginsConfig();
  }

  async getPluginStatus(pluginName: string) {
    return this.crudService.getPluginStatus(pluginName);
  }

  async getAllPluginsStatus() {
    return this.crudService.getAllPluginsStatus();
  }

  async createPlugin(config: PluginConfig): Promise<PluginConfig> {
    return this.crudService.createPlugin(config);
  }

  async updatePlugin(
    pluginName: string,
    updates: Partial<PluginConfig>,
    userId?: string,
  ): Promise<PluginConfig> {
    return this.crudService.updatePlugin(pluginName, updates, userId);
  }

  async deletePlugin(pluginName: string): Promise<void> {
    return this.crudService.deletePlugin(pluginName);
  }

  async enablePlugin(pluginName: string): Promise<PluginConfig> {
    return this.crudService.enablePlugin(pluginName);
  }

  async disablePlugin(pluginName: string): Promise<PluginConfig> {
    return this.crudService.disablePlugin(pluginName);
  }

  async publishPlugin(pluginName: string): Promise<PluginConfig> {
    return this.crudService.publishPlugin(pluginName);
  }

  async unpublishPlugin(pluginName: string): Promise<PluginConfig> {
    return this.crudService.unpublishPlugin(pluginName);
  }

  getConnectionStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    return this.crudService.getConnectionStats();
  }

  async loadPlugin(pluginName: string): Promise<PluginLoadResult> {
    return this.hotReloadService.loadPlugin(pluginName);
  }

  async unloadPlugin(pluginName: string): Promise<PluginUnloadResult> {
    return this.hotReloadService.unloadPlugin(pluginName);
  }

  async reloadPlugin(pluginName: string): Promise<PluginReloadResult> {
    return this.hotReloadService.reloadPlugin(pluginName);
  }

  async reloadAllPlugins(): Promise<PluginReloadResult[]> {
    return this.hotReloadService.reloadAllPlugins();
  }

  getPluginLoadStatus(pluginName: string): PluginLoadStatusInfo | undefined {
    return this.hotReloadService.getPluginLoadStatus(pluginName);
  }

  getAllPluginsLoadStatus(): AllPluginsLoadStatus {
    return this.hotReloadService.getAllPluginsLoadStatus();
  }

  startFileWatcher(): void {
    this.fileWatcher.startWatching();
  }

  stopFileWatcher(): void {
    this.fileWatcher.stopWatching();
  }

  isFileWatcherRunning(): boolean {
    return this.fileWatcher.isWatching();
  }

  async batchEnable(pluginNames: string[]): Promise<BatchOperationResult<PluginConfig>> {
    return this.batchService.batchEnable(pluginNames);
  }

  async batchDisable(pluginNames: string[]): Promise<BatchOperationResult<PluginConfig>> {
    return this.batchService.batchDisable(pluginNames);
  }

  async batchUnpublish(pluginNames: string[]): Promise<BatchOperationResult<PluginConfig>> {
    return this.batchService.batchUnpublish(pluginNames);
  }

  async batchReload(pluginNames: string[]): Promise<BatchOperationResult<PluginReloadResult>> {
    return this.batchService.batchReload(pluginNames);
  }
}
