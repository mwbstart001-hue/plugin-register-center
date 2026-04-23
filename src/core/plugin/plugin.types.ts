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
