import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plugin } from '../../entities';
import { PluginVersionService } from '../plugin-version.service';
import { PluginsConfig } from '../plugin.types';
import { getAllPluginsConfig } from '../../../plugins.config';

@Injectable()
export class PluginSyncService {
  private readonly logger = new Logger(PluginSyncService.name);

  constructor(
    @InjectRepository(Plugin)
    private readonly pluginRepository: Repository<Plugin>,
    private readonly versionService: PluginVersionService,
  ) {}

  async syncPluginsFromConfig(): Promise<void> {
    const allConfigPlugins = this.getAllConfigPlugins();

    for (const [name, config] of Object.entries(allConfigPlugins)) {
      let plugin = await this.findPluginInDb(name);

      if (!plugin) {
        this.logger.log(`Creating plugin from config: ${name}`);
        plugin = await this.createPluginFromConfig(config);
        await this.versionService.createInitialVersion(plugin);
      }
    }
  }

  private getAllConfigPlugins(): PluginsConfig {
    return getAllPluginsConfig();
  }

  private async findPluginInDb(name: string): Promise<Plugin | null> {
    return this.pluginRepository.findOne({
      where: { name, isDeleted: false },
    });
  }

  private async createPluginFromConfig(config: {
    name: string;
    enabled: boolean;
    priority?: number;
    dependencies?: string[];
    metadata?: any;
  }): Promise<Plugin> {
    const plugin = this.pluginRepository.create({
      name: config.name,
      enabled: config.enabled,
      priority: config.priority || 999,
      dependencies: config.dependencies || [],
      metadata: config.metadata,
      latestVersion: config.metadata?.version || '1.0.0',
      isDeleted: false,
    });

    return this.pluginRepository.save(plugin);
  }
}
