import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { pluginScanner, PluginScannerService, DiscoveredPlugin } from '../plugin-scanner.service';
import { PluginRegistryModule, PluginModuleMetadata } from '../plugin-registry.module';
import {
  PluginLoadStatus,
  PluginLoadResult,
  PluginUnloadResult,
  PluginReloadResult,
  PluginLoadStatusInfo,
  AllPluginsLoadStatus,
  PluginHotReloadEvent,
  PluginHotReloadEventType,
} from '../plugin.types';
import {
  DependencyResolver,
  PluginDependencyConfig,
} from '../dependency-resolver.service';
import {
  pluginsConfig,
  getPluginConfig,
} from '../../../plugins.config';

interface PluginLoadRecord {
  pluginName: string;
  status: PluginLoadStatus;
  loadedAt?: Date;
  lastReloadedAt?: Date;
  error?: string;
  loadCount: number;
  unloadCount: number;
  metadata?: PluginModuleMetadata;
}

@Injectable()
export class PluginHotReloadService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PluginHotReloadService.name);
  private readonly loadRecords: Map<string, PluginLoadRecord> = new Map();
  private readonly loadingPlugins: Set<string> = new Set();
  private readonly scanner: PluginScannerService;

  constructor() {
    this.scanner = pluginScanner;
  }

  onModuleInit() {
    this.initializeLoadRecords();
    this.logger.log('PluginHotReloadService initialized');
  }

  onModuleDestroy() {
    this.logger.log('PluginHotReloadService destroyed');
  }

  private initializeLoadRecords(): void {
    const activePlugins = PluginRegistryModule.getActivePlugins();
    const allMetadata = PluginRegistryModule.getAllPluginMetadata();

    for (const pluginName of Object.keys(pluginsConfig)) {
      const isActive = activePlugins.includes(pluginName);
      const metadata = allMetadata.find(m => m.name === pluginName);

      this.loadRecords.set(pluginName, {
        pluginName,
        status: isActive ? PluginLoadStatus.LOADED : PluginLoadStatus.NOT_LOADED,
        loadedAt: isActive ? new Date() : undefined,
        loadCount: isActive ? 1 : 0,
        unloadCount: 0,
        metadata,
      });
    }

    this.logger.log(`Initialized ${this.loadRecords.size} plugin load records`);
  }

  private getOrCreateRecord(pluginName: string): PluginLoadRecord {
    let record = this.loadRecords.get(pluginName);
    if (!record) {
      record = {
        pluginName,
        status: PluginLoadStatus.NOT_LOADED,
        loadCount: 0,
        unloadCount: 0,
      };
      this.loadRecords.set(pluginName, record);
    }
    return record;
  }

  private emitHotReloadEvent(
    eventType: PluginHotReloadEventType,
    pluginName: string,
    details: PluginHotReloadEvent['details'],
  ): void {
    const event: PluginHotReloadEvent = {
      eventType,
      pluginName,
      timestamp: new Date().toISOString(),
      details,
    };
    this.logger.debug(`Hot reload event: ${eventType} - ${pluginName}`);
  }

  async loadPlugin(pluginName: string): Promise<PluginLoadResult> {
    const record = this.getOrCreateRecord(pluginName);

    if (this.loadingPlugins.has(pluginName)) {
      return {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" is already being loaded`,
        status: record.status,
        error: 'PLUGIN_LOADING_IN_PROGRESS',
      };
    }

    if (record.status === PluginLoadStatus.LOADED) {
      return {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" is already loaded`,
        status: PluginLoadStatus.LOADED,
        loadedAt: record.loadedAt,
      };
    }

    const config = getPluginConfig(pluginName);
    if (!config) {
      return {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" not found in configuration`,
        status: PluginLoadStatus.ERROR,
        error: 'PLUGIN_NOT_FOUND',
      };
    }

    if (!config.enabled) {
      return {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" is disabled`,
        status: PluginLoadStatus.ERROR,
        error: 'PLUGIN_DISABLED',
      };
    }

    const dependenciesResult = await this.validateDependencies(pluginName);
    if (!dependenciesResult.success) {
      record.status = PluginLoadStatus.ERROR;
      record.error = dependenciesResult.error;
      return {
        success: false,
        pluginName,
        message: dependenciesResult.message,
        status: PluginLoadStatus.ERROR,
        error: dependenciesResult.error,
      };
    }

    this.loadingPlugins.add(pluginName);
    record.status = PluginLoadStatus.LOADING;

    try {
      this.scanner.clearCache();
      const discoveredPlugins = this.scanner.scanPlugins();
      const discoveredPlugin = discoveredPlugins.find(p => p.name === pluginName);

      if (!discoveredPlugin) {
        record.status = PluginLoadStatus.ERROR;
        record.error = 'PLUGIN_MODULE_NOT_FOUND';
        return {
          success: false,
          pluginName,
          message: `Plugin module "${pluginName}" not found`,
          status: PluginLoadStatus.ERROR,
          error: 'PLUGIN_MODULE_NOT_FOUND',
        };
      }

      this.clearModuleCache(pluginName);

      const now = new Date();
      record.status = PluginLoadStatus.LOADED;
      record.loadedAt = now;
      record.loadCount++;
      record.error = undefined;

      this.emitHotReloadEvent(PluginHotReloadEventType.PLUGIN_LOADED, pluginName, {
        status: PluginLoadStatus.LOADED,
        message: `Plugin "${pluginName}" loaded successfully`,
      });

      return {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" loaded successfully`,
        status: PluginLoadStatus.LOADED,
        loadedAt: now,
      };
    } catch (error) {
      const errorMessage = (error as Error).message;
      record.status = PluginLoadStatus.ERROR;
      record.error = errorMessage;

      this.emitHotReloadEvent(PluginHotReloadEventType.PLUGIN_LOAD_ERROR, pluginName, {
        status: PluginLoadStatus.ERROR,
        message: `Failed to load plugin "${pluginName}"`,
        error: errorMessage,
      });

      return {
        success: false,
        pluginName,
        message: `Failed to load plugin "${pluginName}": ${errorMessage}`,
        status: PluginLoadStatus.ERROR,
        error: errorMessage,
      };
    } finally {
      this.loadingPlugins.delete(pluginName);
    }
  }

  async unloadPlugin(pluginName: string): Promise<PluginUnloadResult> {
    const record = this.getOrCreateRecord(pluginName);

    if (this.loadingPlugins.has(pluginName)) {
      return {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" is being loaded, cannot unload`,
        status: record.status,
        error: 'PLUGIN_LOADING_IN_PROGRESS',
      };
    }

    if (record.status !== PluginLoadStatus.LOADED && record.status !== PluginLoadStatus.ERROR) {
      return {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" is not loaded`,
        status: PluginLoadStatus.NOT_LOADED,
      };
    }

    const dependents = this.getDependents(pluginName);
    if (dependents.length > 0) {
      return {
        success: false,
        pluginName,
        message: `Cannot unload plugin "${pluginName}": it is depended on by ${dependents.join(', ')}`,
        status: record.status,
        error: 'PLUGIN_HAS_DEPENDENTS',
      };
    }

    record.status = PluginLoadStatus.UNLOADING;

    try {
      this.clearModuleCache(pluginName);
      this.scanner.clearCache();

      const now = new Date();
      record.status = PluginLoadStatus.NOT_LOADED;
      record.unloadCount++;
      record.error = undefined;

      this.emitHotReloadEvent(PluginHotReloadEventType.PLUGIN_UNLOADED, pluginName, {
        status: PluginLoadStatus.NOT_LOADED,
        message: `Plugin "${pluginName}" unloaded successfully`,
      });

      return {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" unloaded successfully`,
        status: PluginLoadStatus.NOT_LOADED,
        unloadedAt: now,
      };
    } catch (error) {
      const errorMessage = (error as Error).message;
      record.status = PluginLoadStatus.ERROR;
      record.error = errorMessage;

      return {
        success: false,
        pluginName,
        message: `Failed to unload plugin "${pluginName}": ${errorMessage}`,
        status: PluginLoadStatus.ERROR,
        error: errorMessage,
      };
    }
  }

  async reloadPlugin(pluginName: string): Promise<PluginReloadResult> {
    const record = this.getOrCreateRecord(pluginName);
    const previousStatus = record.status;

    let unloadResult: PluginUnloadResult | undefined;

    if (record.status === PluginLoadStatus.LOADED || record.status === PluginLoadStatus.ERROR) {
      unloadResult = await this.unloadPlugin(pluginName);
      if (!unloadResult.success && unloadResult.error !== 'PLUGIN_LOADING_IN_PROGRESS') {
        return {
          success: false,
          pluginName,
          message: `Failed to unload plugin "${pluginName}" before reload`,
          status: record.status,
          unloadResult,
          error: unloadResult.error,
        };
      }
    }

    const loadResult = await this.loadPlugin(pluginName);

    if (loadResult.success) {
      record.lastReloadedAt = new Date();
      this.emitHotReloadEvent(PluginHotReloadEventType.PLUGIN_RELOADED, pluginName, {
        status: PluginLoadStatus.LOADED,
        message: `Plugin "${pluginName}" reloaded successfully`,
        previousStatus,
      });
    }

    return {
      success: loadResult.success,
      pluginName,
      message: loadResult.success
        ? `Plugin "${pluginName}" reloaded successfully`
        : `Failed to reload plugin "${pluginName}": ${loadResult.message}`,
      status: loadResult.status,
      unloadResult,
      loadResult,
      error: loadResult.error,
    };
  }

  async reloadAllPlugins(): Promise<PluginReloadResult[]> {
    const pluginNames = Array.from(this.loadRecords.keys());
    const results: PluginReloadResult[] = [];

    const sortedPlugins = this.getSortedByDependencyOrder(pluginNames);

    for (const pluginName of sortedPlugins) {
      const result = await this.reloadPlugin(pluginName);
      results.push(result);
    }

    return results;
  }

  getPluginLoadStatus(pluginName: string): PluginLoadStatusInfo | undefined {
    const record = this.loadRecords.get(pluginName);
    if (!record) {
      return undefined;
    }

    return {
      pluginName: record.pluginName,
      status: record.status,
      loadedAt: record.loadedAt,
      lastReloadedAt: record.lastReloadedAt,
      error: record.error,
      loadCount: record.loadCount,
      unloadCount: record.unloadCount,
    };
  }

  getAllPluginsLoadStatus(): AllPluginsLoadStatus {
    const plugins = Array.from(this.loadRecords.values()).map(record => ({
      pluginName: record.pluginName,
      status: record.status,
      loadedAt: record.loadedAt,
      lastReloadedAt: record.lastReloadedAt,
      error: record.error,
      loadCount: record.loadCount,
      unloadCount: record.unloadCount,
    }));

    return {
      total: plugins.length,
      loaded: plugins.filter(p => p.status === PluginLoadStatus.LOADED).length,
      loading: plugins.filter(p => p.status === PluginLoadStatus.LOADING).length,
      unloading: plugins.filter(p => p.status === PluginLoadStatus.UNLOADING).length,
      notLoaded: plugins.filter(p => p.status === PluginLoadStatus.NOT_LOADED).length,
      error: plugins.filter(p => p.status === PluginLoadStatus.ERROR).length,
      plugins,
    };
  }

  private async validateDependencies(
    pluginName: string,
  ): Promise<{ success: boolean; message: string; error?: string }> {
    const config = getPluginConfig(pluginName);
    if (!config) {
      return { success: false, message: `Plugin "${pluginName}" not found`, error: 'PLUGIN_NOT_FOUND' };
    }

    const allConfigs: PluginDependencyConfig[] = [];
    for (const [name, cfg] of Object.entries(pluginsConfig)) {
      allConfigs.push({
        name: cfg.name,
        enabled: cfg.enabled,
        priority: cfg.priority || 999,
        dependencies: cfg.dependencies || [],
      });
    }

    const result = DependencyResolver.resolveDependencies(allConfigs);

    if (result.validationErrors.length > 0) {
      const errorsForPlugin = result.validationErrors.filter(
        e => e.plugin === pluginName || e.dependency === pluginName,
      );

      if (errorsForPlugin.length > 0) {
        return {
          success: false,
          message: errorsForPlugin[0].message,
          error: errorsForPlugin[0].type,
        };
      }
    }

    return { success: true, message: 'Dependencies validated successfully' };
  }

  private getDependents(pluginName: string): string[] {
    const dependents: string[] = [];

    for (const [name, config] of Object.entries(pluginsConfig)) {
      if (name === pluginName) continue;
      if (config.dependencies?.includes(pluginName)) {
        const record = this.loadRecords.get(name);
        if (record?.status === PluginLoadStatus.LOADED) {
          dependents.push(name);
        }
      }
    }

    return dependents;
  }

  private getSortedByDependencyOrder(pluginNames: string[]): string[] {
    const allConfigs: PluginDependencyConfig[] = [];

    for (const name of pluginNames) {
      const config = getPluginConfig(name);
      if (config) {
        allConfigs.push({
          name: config.name,
          enabled: config.enabled,
          priority: config.priority || 999,
          dependencies: config.dependencies || [],
        });
      }
    }

    const result = DependencyResolver.resolveDependencies(allConfigs);

    if (result.validationErrors.length === 0 && result.sortedPlugins.length > 0) {
      return result.sortedPlugins;
    }

    return pluginNames;
  }

  private clearModuleCache(pluginName: string): void {
    const pluginsDir = this.scanner.getPluginsDir();
    const pluginDir = `${pluginsDir}/${pluginName}`;

    for (const key in require.cache) {
      if (key.includes(pluginDir) || key.includes(`plugins/${pluginName}`)) {
        delete require.cache[key];
        this.logger.debug(`Cleared module cache: ${key}`);
      }
    }
  }

  getPluginLoadStatusByStatus(status: PluginLoadStatus): PluginLoadStatusInfo[] {
    return Array.from(this.loadRecords.values())
      .filter(r => r.status === status)
      .map(r => ({
        pluginName: r.pluginName,
        status: r.status,
        loadedAt: r.loadedAt,
        lastReloadedAt: r.lastReloadedAt,
        error: r.error,
        loadCount: r.loadCount,
        unloadCount: r.unloadCount,
      }));
  }
}
