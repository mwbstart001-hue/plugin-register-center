export interface PluginConfig {
  name: string;
  enabled: boolean;
  priority?: number;
  dependencies?: string[];
  metadata?: {
    version?: string;
    description?: string;
    author?: string;
  };
}

export interface PluginsConfig {
  [pluginName: string]: PluginConfig;
}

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

export let pluginsConfig: PluginsConfig = JSON.parse(
  JSON.stringify(initialPluginsConfig),
);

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
  return JSON.parse(JSON.stringify(pluginsConfig));
}

export function setPluginEnabled(pluginName: string, enabled: boolean): PluginConfig | null {
  const plugin = pluginsConfig[pluginName];
  if (!plugin) {
    return null;
  }

  plugin.enabled = enabled;
  return { ...plugin };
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
  return { ...plugin };
}

export function createPluginConfig(pluginName: string, config: PluginConfig): PluginConfig {
  pluginsConfig[pluginName] = { ...config };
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
  pluginsConfig = JSON.parse(JSON.stringify(initialPluginsConfig));
}
