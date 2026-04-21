import { DynamicModule, Module, Type } from '@nestjs/common';
import { pluginsConfig, isPluginEnabled, getEnabledPlugins } from '../../plugins.config';

export interface PluginModuleMetadata {
  module: Type<any>;
  name: string;
  enabled: boolean;
  priority: number;
  dependencies: string[];
}

@Module({})
export class PluginRegistryModule {
  private static pluginModules: Map<string, PluginModuleMetadata> = new Map();

  static forRoot(plugins: Record<string, Type<any>>): DynamicModule {
    const enabledPlugins = getEnabledPlugins();
    console.log(`[PluginRegistry] Enabled plugins: ${enabledPlugins.join(', ')}`);

    const dynamicModules: DynamicModule[] = [];

    for (const pluginName of enabledPlugins) {
      const pluginModule = plugins[pluginName];
      const config = pluginsConfig[pluginName];

      if (pluginModule && typeof (pluginModule as any).register === 'function') {
        console.log(`[PluginRegistry] Loading plugin: ${pluginName}`);
        const registered = (pluginModule as any).register();
        dynamicModules.push(registered);

        this.pluginModules.set(pluginName, {
          module: pluginModule,
          name: pluginName,
          enabled: true,
          priority: config?.priority || 999,
          dependencies: config?.dependencies || [],
        });
      } else if (pluginModule) {
        console.log(`[PluginRegistry] Loading plugin (direct): ${pluginName}`);
        dynamicModules.push({ module: pluginModule });

        this.pluginModules.set(pluginName, {
          module: pluginModule,
          name: pluginName,
          enabled: true,
          priority: config?.priority || 999,
          dependencies: config?.dependencies || [],
        });
      }
    }

    console.log(`[PluginRegistry] Loaded ${dynamicModules.length} plugins`);

    return {
      module: PluginRegistryModule,
      imports: dynamicModules,
      providers: [],
      exports: [],
    };
  }

  static isPluginActive(pluginName: string): boolean {
    return this.pluginModules.has(pluginName) && isPluginEnabled(pluginName);
  }

  static getActivePlugins(): string[] {
    return Array.from(this.pluginModules.keys());
  }

  static getPluginMetadata(pluginName: string): PluginModuleMetadata | undefined {
    return this.pluginModules.get(pluginName);
  }

  static getAllPluginMetadata(): PluginModuleMetadata[] {
    return Array.from(this.pluginModules.values());
  }
}
