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

export const pluginsConfig: PluginsConfig = {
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
