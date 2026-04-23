import { PluginConfig, PluginsConfig } from './core/plugin/plugin.types';

export { PluginConfig, PluginsConfig } from './core/plugin/plugin.types';

export const initialPluginsConfig: PluginsConfig = {
  cms: {
    name: 'cms',
    enabled: true,
    priority: 10,
    dependencies: [],
    metadata: {
      version: '1.0.0',
      description: 'Content Management System Plugin',
      author: 'Plugin Registry',
    },
  },
  member: {
    name: 'member',
    enabled: true,
    priority: 20,
    dependencies: [],
    metadata: {
      version: '1.0.0',
      description: 'Member Management System Plugin',
      author: 'Plugin Registry',
    },
  },
};

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export let pluginsConfig: PluginsConfig = deepClone(initialPluginsConfig);

export function getPluginsConfig(): PluginsConfig {
  return pluginsConfig;
}

export function updatePluginsConfig(newConfig: PluginsConfig): void {
  const cloned = deepClone(newConfig);
  Object.keys(pluginsConfig).forEach(key => delete pluginsConfig[key]);
  Object.assign(pluginsConfig, cloned);
}

export function mergePluginsConfig(additionalConfig: PluginsConfig): void {
  for (const [name, config] of Object.entries(additionalConfig)) {
    if (pluginsConfig[name]) {
      pluginsConfig[name] = {
        ...config,
        ...pluginsConfig[name],
      };
    } else {
      pluginsConfig[name] = deepClone(config);
    }
  }
}

export function isPluginEnabled(pluginName: string): boolean {
  const plugin = pluginsConfig[pluginName];
  return plugin?.enabled ?? false;
}

export function getPluginConfig(pluginName: string): PluginConfig | undefined {
  return pluginsConfig[pluginName];
}

export function getEnabledPlugins(): string[] {
  return Object.entries(pluginsConfig)
    .filter(([_, config]) => config.enabled)
    .map(([name]) => name)
    .sort((a, b) => {
      const priorityA = pluginsConfig[a].priority || 999;
      const priorityB = pluginsConfig[b].priority || 999;
      return priorityA - priorityB;
    });
}

export function getAllPluginsConfig(): PluginsConfig {
  return deepClone(pluginsConfig);
}

export function setPluginEnabled(pluginName: string, enabled: boolean): PluginConfig | null {
  const plugin = pluginsConfig[pluginName];
  if (!plugin) {
    return null;
  }

  plugin.enabled = enabled;
  return deepClone(plugin);
}

export function updatePluginConfig(
  pluginName: string,
  updates: Partial<PluginConfig>,
): PluginConfig | null {
  const plugin = pluginsConfig[pluginName];
  if (!plugin) {
    return null;
  }

  Object.assign(plugin, updates);
  return deepClone(plugin);
}

export function createPluginConfig(pluginName: string, config: PluginConfig): PluginConfig {
  pluginsConfig[pluginName] = deepClone(config);
  return pluginsConfig[pluginName];
}

export function deletePluginConfig(pluginName: string): boolean {
  if (!(pluginName in pluginsConfig)) {
    return false;
  }

  delete pluginsConfig[pluginName];
  return true;
}

export function resetPluginsConfig(): void {
  const resetConfig = deepClone(initialPluginsConfig);
  Object.keys(pluginsConfig).forEach(key => delete pluginsConfig[key]);
  Object.assign(pluginsConfig, resetConfig);
}
