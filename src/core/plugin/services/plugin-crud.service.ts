import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plugin } from '../../entities';
import { PluginVersionService } from '../plugin-version.service';
import { PluginConfig } from '../plugin.types';
import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
  setPluginEnabled,
  updatePluginConfig,
  createPluginConfig,
  deletePluginConfig,
} from '../../../plugins.config';
import { PluginRegistryModule } from '../plugin-registry.module';
import {
  PluginEventType,
  PluginState,
} from '../../../modules/websocket/types/websocket.types';
import { VersionBumpType } from '../dto/plugin-version.dto';
import { PluginStateService } from './plugin-state.service';
import { PluginEventService } from './plugin-event.service';

@Injectable()
export class PluginCrudService {
  private readonly logger = new Logger(PluginCrudService.name);

  constructor(
    @InjectRepository(Plugin)
    private readonly pluginRepository: Repository<Plugin>,
    private readonly versionService: PluginVersionService,
    private readonly stateService: PluginStateService,
    private readonly eventService: PluginEventService,
  ) {}

  isPluginEnabled(pluginName: string): boolean {
    return isPluginEnabled(pluginName);
  }

  isPluginActive(pluginName: string): boolean {
    return PluginRegistryModule.isPluginActive(pluginName);
  }

  getPluginConfig(pluginName: string): PluginConfig | undefined {
    return getPluginConfig(pluginName);
  }

  getEnabledPlugins(): string[] {
    return getEnabledPlugins();
  }

  getActivePlugins(): string[] {
    return PluginRegistryModule.getActivePlugins();
  }

  getAllPluginsConfig() {
    return getAllPluginsConfig();
  }

  async getPluginStatus(pluginName: string) {
    const config = getPluginConfig(pluginName);
    const isActive = PluginRegistryModule.isPluginActive(pluginName);
    const metadata = PluginRegistryModule.getPluginMetadata(pluginName);

    let dbPlugin: Plugin | null = null;
    try {
      dbPlugin = await this.pluginRepository.findOne({
        where: { name: pluginName, isDeleted: false },
      });
    } catch (e) {
      // Ignore DB errors for status
    }

    return {
      name: pluginName,
      enabled: isPluginEnabled(pluginName),
      active: isActive,
      config,
      metadata,
      latestVersion: dbPlugin?.latestVersion,
    };
  }

  async getAllPluginsStatus() {
    const statuses = [];

    for (const pluginName of Object.keys(pluginsConfig)) {
      statuses.push(await this.getPluginStatus(pluginName));
    }

    return statuses;
  }

  async createPlugin(config: PluginConfig): Promise<PluginConfig> {
    const pluginName = config.name;

    if (pluginsConfig[pluginName]) {
      throw new ConflictException(`Plugin "${pluginName}" already exists`);
    }

    const existingDbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName },
    });

    if (existingDbPlugin) {
      throw new ConflictException(
        `Plugin "${pluginName}" already exists in database`,
      );
    }

    const created = createPluginConfig(pluginName, config);

    const plugin = this.pluginRepository.create({
      name: config.name,
      enabled: config.enabled,
      priority: config.priority || 999,
      dependencies: config.dependencies || [],
      metadata: config.metadata,
      latestVersion: config.metadata?.version || '1.0.0',
      isDeleted: false,
    });

    const savedPlugin = await this.pluginRepository.save(plugin);
    await this.versionService.createInitialVersion(savedPlugin);

    const state = this.stateService.buildPluginState(created);
    this.eventService.emitPluginEvent(
      PluginEventType.CREATED,
      savedPlugin.id,
      pluginName,
      {
        currentState: state,
        changedFields: ['name', 'enabled', 'priority'],
      },
    );

    this.logger.log(`Plugin created: ${pluginName}`);
    return created;
  }

  async updatePlugin(
    pluginName: string,
    updates: Partial<PluginConfig>,
    userId?: string,
  ): Promise<PluginConfig> {
    const originalConfig = getPluginConfig(pluginName);

    if (!originalConfig) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!dbPlugin) {
      throw new NotFoundException(
        `Plugin "${pluginName}" not found in database`,
      );
    }

    const previousState = this.stateService.buildPluginState(originalConfig);

    const updated = updatePluginConfig(pluginName, updates);

    if (!updated) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const changedFields = this.stateService.getChangedFields(
      originalConfig,
      updated,
    );

    if (changedFields.length > 0) {
      await this.pluginRepository.update(
        { id: dbPlugin.id },
        {
          enabled: updated.enabled,
          priority: updated.priority,
          dependencies: updated.dependencies,
          metadata: updated.metadata,
        },
      );

      await this.versionService.publishVersion(
        pluginName,
        {
          bumpType: VersionBumpType.PATCH,
          changelog: `Updated fields: ${changedFields.join(', ')}`,
          setAsLatest: true,
        },
        userId,
      );

      const currentState = this.stateService.buildPluginState(updated);
      this.eventService.emitPluginEvent(
        PluginEventType.UPDATED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
          currentState,
          changedFields,
        },
      );

      this.logger.log(
        `Plugin updated: ${pluginName}, changed fields: ${changedFields.join(', ')}`,
      );
    }

    return updated;
  }

  async deletePlugin(pluginName: string): Promise<void> {
    const config = getPluginConfig(pluginName);

    if (!config) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    const previousState = this.stateService.buildPluginState(config);

    const deleted = deletePluginConfig(pluginName);

    if (!deleted) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    if (dbPlugin) {
      await this.pluginRepository.update(
        { id: dbPlugin.id },
        { isDeleted: true },
      );

      this.eventService.emitPluginEvent(
        PluginEventType.DELETED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
        },
      );
    } else {
      this.logger.warn(`Plugin ${pluginName} not found in database, skipping event emission`);
    }

    this.logger.log(`Plugin deleted: ${pluginName}`);
  }

  async enablePlugin(pluginName: string): Promise<PluginConfig> {
    const originalConfig = getPluginConfig(pluginName);

    if (!originalConfig) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    if (originalConfig.enabled) {
      return originalConfig;
    }

    const previousState = this.stateService.buildPluginState(originalConfig);

    const updated = setPluginEnabled(pluginName, true);

    if (!updated) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (dbPlugin) {
      await this.pluginRepository.update(
        { id: dbPlugin.id },
        { enabled: true },
      );
    }

    const currentState = this.stateService.buildPluginState(updated);

    if (dbPlugin) {
      this.eventService.emitPluginEvent(
        PluginEventType.ENABLED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
          currentState,
          changedFields: ['enabled'],
        },
      );
    } else {
      this.logger.warn(`Plugin ${pluginName} not found in database, skipping event emission`);
    }

    this.logger.log(`Plugin enabled: ${pluginName}`);
    return updated;
  }

  async disablePlugin(pluginName: string): Promise<PluginConfig> {
    const originalConfig = getPluginConfig(pluginName);

    if (!originalConfig) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    if (!originalConfig.enabled) {
      return originalConfig;
    }

    const previousState = this.stateService.buildPluginState(originalConfig);

    const updated = setPluginEnabled(pluginName, false);

    if (!updated) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (dbPlugin) {
      await this.pluginRepository.update(
        { id: dbPlugin.id },
        { enabled: false },
      );
    }

    const currentState = this.stateService.buildPluginState(updated);

    if (dbPlugin) {
      this.eventService.emitPluginEvent(
        PluginEventType.DISABLED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
          currentState,
          changedFields: ['enabled'],
        },
      );
    } else {
      this.logger.warn(`Plugin ${pluginName} not found in database, skipping event emission`);
    }

    this.logger.log(`Plugin disabled: ${pluginName}`);
    return updated;
  }

  async publishPlugin(pluginName: string): Promise<PluginConfig> {
    const originalConfig = getPluginConfig(pluginName);

    if (!originalConfig) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    const previousState = this.stateService.buildPluginState(originalConfig);
    previousState.active = false;

    const currentState = { ...previousState, active: true };

    if (dbPlugin) {
      this.eventService.emitPluginEvent(
        PluginEventType.PUBLISHED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
          currentState,
          changedFields: ['active'],
        },
      );
    } else {
      this.logger.warn(`Plugin ${pluginName} not found in database, skipping event emission`);
    }

    this.logger.log(`Plugin published: ${pluginName}`);
    return originalConfig;
  }

  async unpublishPlugin(pluginName: string): Promise<PluginConfig> {
    const config = getPluginConfig(pluginName);

    if (!config) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const dbPlugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    const previousState = this.stateService.buildPluginState(config);
    previousState.active = true;

    const currentState = { ...previousState, active: false };

    if (dbPlugin) {
      this.eventService.emitPluginEvent(
        PluginEventType.UNPUBLISHED,
        dbPlugin.id,
        pluginName,
        {
          previousState,
          currentState,
          changedFields: ['active'],
        },
      );
    } else {
      this.logger.warn(`Plugin ${pluginName} not found in database, skipping event emission`);
    }

    this.logger.log(`Plugin unpublished: ${pluginName}`);
    return config;
  }

  getConnectionStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    this.logger.warn(
      'getConnectionStats() is deprecated in PluginService. ' +
      'Use WebSocket module endpoints for connection statistics.',
    );
    return {
      connectedClients: 0,
      totalSubscriptions: 0,
      activePlugins: 0,
    };
  }
}
