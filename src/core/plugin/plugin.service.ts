import { Injectable, OnModuleInit } from '@nestjs/common';
import { PluginRegistryModule } from './plugin-registry.module';
import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
} from '../../plugins.config';

@Injectable()
export class PluginService implements OnModuleInit {
  onModuleInit() {
    const enabledPlugins = getEnabledPlugins();
    console.log(`[PluginService] Initialized with enabled plugins: ${enabledPlugins.join(', ')}`);
  }

  isPluginEnabled(pluginName: string): boolean {
    return isPluginEnabled(pluginName);
  }

  isPluginActive(pluginName: string): boolean {
    return PluginRegistryModule.isPluginActive(pluginName);
  }

  getPluginConfig(pluginName: string) {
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

  getPluginStatus(pluginName: string) {
    const config = getPluginConfig(pluginName);
    const isActive = PluginRegistryModule.isPluginActive(pluginName);
    const metadata = PluginRegistryModule.getPluginMetadata(pluginName);

    return {
      name: pluginName,
      enabled: isPluginEnabled(pluginName),
      active: isActive,
      config,
      metadata,
    };
  }

  getAllPluginsStatus() {
    const statuses = [];

    for (const pluginName of Object.keys(pluginsConfig)) {
      statuses.push(this.getPluginStatus(pluginName));
    }

    return statuses;
  }
}
