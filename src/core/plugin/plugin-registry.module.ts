import { DynamicModule, Module, Type } from '@nestjs/common';
import {
  pluginsConfig,
  isPluginEnabled,
  getEnabledPlugins,
  initialPluginsConfig,
  mergePluginsConfig,
  PluginsConfig,
  PluginConfig,
} from '../../plugins.config';
import { PluginScannerService, DiscoveredPlugin, PluginModuleMap } from './plugin-scanner.service';

export interface PluginModuleMetadata {
  module: Type<any>;
  name: string;
  enabled: boolean;
  priority: number;
  dependencies: string[];
}

export interface PluginDiscoveryResult {
  discoveredPlugins: DiscoveredPlugin[];
  pluginModuleMap: PluginModuleMap;
  mergedConfig: PluginsConfig;
}

@Module({})
export class PluginRegistryModule {
  private static pluginModules: Map<string, PluginModuleMetadata> = new Map();
  private static discoveryResult: PluginDiscoveryResult | null = null;

  static discoverAndConfigurePlugins(): PluginDiscoveryResult {
    if (this.discoveryResult) {
      return this.discoveryResult;
    }

    console.log('[PluginRegistry] =========================================');
    console.log('[PluginRegistry] Starting plugin auto-discovery...');
    console.log('[PluginRegistry] =========================================');

    const scanner = PluginScannerService.getInstance();
    const discoveredPlugins = scanner.scanPlugins();
    const pluginModuleMap = scanner.getPluginModuleMap();

    console.log(`[PluginRegistry] Discovered ${discoveredPlugins.length} plugins from plugins/ directory`);

    const discoveredConfig: PluginsConfig = {};
    for (const plugin of discoveredPlugins) {
      discoveredConfig[plugin.name] = {
        name: plugin.name,
        enabled: plugin.config?.enabled ?? true,
        priority: plugin.config?.priority ?? 999,
        dependencies: plugin.config?.dependencies ?? [],
        metadata: plugin.config?.metadata,
      };
    }

    console.log('[PluginRegistry] Merging configurations...');
    console.log(`[PluginRegistry]  - Auto-discovered config: ${Object.keys(discoveredConfig).join(', ')}`);
    console.log(`[PluginRegistry]  - Hardcoded config: ${Object.keys(initialPluginsConfig).join(', ')}`);

    const mergedConfig: PluginsConfig = { ...discoveredConfig };

    for (const [name, config] of Object.entries(initialPluginsConfig)) {
      if (mergedConfig[name]) {
        mergedConfig[name] = {
          ...mergedConfig[name],
          ...config,
        };
      } else {
        mergedConfig[name] = { ...config };
      }
    }

    mergePluginsConfig(mergedConfig);

    console.log(`[PluginRegistry] Merged config has ${Object.keys(mergedConfig).length} plugins: ${Object.keys(mergedConfig).join(', ')}`);
    console.log('[PluginRegistry] =========================================');

    this.discoveryResult = {
      discoveredPlugins,
      pluginModuleMap,
      mergedConfig,
    };

    return this.discoveryResult;
  }

  static forRoot(plugins?: Record<string, Type<any>>): DynamicModule {
    console.log('[PluginRegistry] PluginRegistryModule.forRoot() called');

    let pluginMap: PluginModuleMap;
    let useAutoDiscovery = false;

    if (plugins && Object.keys(plugins).length > 0) {
      console.log(`[PluginRegistry] Using explicitly provided plugins: ${Object.keys(plugins).join(', ')}`);
      pluginMap = plugins;
    } else {
      console.log('[PluginRegistry] No explicit plugins provided, starting auto-discovery...');
      useAutoDiscovery = true;
      const discovery = this.discoverAndConfigurePlugins();
      pluginMap = discovery.pluginModuleMap;
    }

    const enabledPlugins = getEnabledPlugins();
    console.log(`[PluginRegistry] Enabled plugins (from config): ${enabledPlugins.join(', ')}`);

    const availablePlugins = Object.keys(pluginMap);
    console.log(`[PluginRegistry] Available plugin modules: ${availablePlugins.join(', ')}`);

    const pluginsToLoad = enabledPlugins.filter(name => pluginMap[name]);
    console.log(`[PluginRegistry] Plugins to load: ${pluginsToLoad.length > 0 ? pluginsToLoad.join(', ') : '(none)'}`);

    if (pluginsToLoad.length === 0 && availablePlugins.length > 0) {
      console.warn(`[PluginRegistry] Warning: No plugins enabled! Available: ${availablePlugins.join(', ')}`);
    }

    const dynamicModules: DynamicModule[] = [];

    for (const pluginName of pluginsToLoad) {
      const pluginModule = pluginMap[pluginName];
      const config = pluginsConfig[pluginName];

      if (pluginModule && typeof (pluginModule as any).register === 'function') {
        console.log(`[PluginRegistry] Loading plugin with register(): ${pluginName}`);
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
        console.log(`[PluginRegistry] Loading plugin directly: ${pluginName}`);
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

    console.log(`[PluginRegistry] Loaded ${dynamicModules.length} plugin(s)`);
    console.log('[PluginRegistry] =========================================');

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

  static getDiscoveryResult(): PluginDiscoveryResult | null {
    return this.discoveryResult;
  }

  static clearCache(): void {
    this.pluginModules.clear();
    this.discoveryResult = null;
    PluginScannerService.getInstance().clearCache();
  }
}
