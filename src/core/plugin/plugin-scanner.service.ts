import * as fs from 'fs';
import * as path from 'path';
import { Type } from '@nestjs/common';
import { PluginConfig } from './plugin.types';

export interface DiscoveredPlugin {
  name: string;
  modulePath: string;
  module: Type<any>;
  moduleName: string;
  config?: Partial<PluginConfig>;
}

export type PluginModuleMap = Record<string, Type<any>>;

export class PluginScannerService {
  private static instance: PluginScannerService;
  private pluginsDir: string;
  private cachedPlugins: DiscoveredPlugin[] | null = null;
  private cachedModuleMap: PluginModuleMap | null = null;

  private constructor() {
    this.pluginsDir = this.resolvePluginsDir();
  }

  static getInstance(): PluginScannerService {
    if (!PluginScannerService.instance) {
      PluginScannerService.instance = new PluginScannerService();
    }
    return PluginScannerService.instance;
  }

  private resolvePluginsDir(): string {
    const srcPath = path.join(process.cwd(), 'src', 'plugins');
    if (fs.existsSync(srcPath)) {
      console.log(`[PluginScanner] Using source plugins directory: ${srcPath}`);
      return srcPath;
    }

    const distPath = path.join(process.cwd(), 'dist', 'plugins');
    if (fs.existsSync(distPath)) {
      console.log(`[PluginScanner] Using dist plugins directory: ${distPath}`);
      return distPath;
    }

    console.warn(`[PluginScanner] Plugins directory not found, using default: ${srcPath}`);
    return srcPath;
  }

  scanPlugins(): DiscoveredPlugin[] {
    if (this.cachedPlugins !== null) {
      return this.cachedPlugins;
    }

    const plugins: DiscoveredPlugin[] = [];

    if (!fs.existsSync(this.pluginsDir)) {
      console.warn(`[PluginScanner] Plugins directory does not exist: ${this.pluginsDir}`);
      this.cachedPlugins = plugins;
      this.cachedModuleMap = {};
      return plugins;
    }

    const dirs = fs.readdirSync(this.pluginsDir, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);

    console.log(`[PluginScanner] Found ${dirs.length} plugin directories: ${dirs.join(', ')}`);

    for (const pluginName of dirs) {
      const discovered = this.discoverPlugin(pluginName);
      if (discovered) {
        plugins.push(discovered);
      }
    }

    this.cachedPlugins = plugins;
    this.cachedModuleMap = plugins.reduce((acc, p) => {
      acc[p.name] = p.module;
      return acc;
    }, {} as PluginModuleMap);

    console.log(`[PluginScanner] Successfully discovered ${plugins.length} plugins: ${plugins.map(p => p.name).join(', ')}`);

    return plugins;
  }

  getPluginModuleMap(): PluginModuleMap {
    if (this.cachedModuleMap === null) {
      this.scanPlugins();
    }
    return this.cachedModuleMap || {};
  }

  private discoverPlugin(pluginName: string): DiscoveredPlugin | null {
    const pluginDir = path.join(this.pluginsDir, pluginName);
    const moduleFileName = `${pluginName}.module`;

    const extensions = ['.ts', '.js'];
    let modulePath: string | null = null;

    for (const ext of extensions) {
      const filePath = path.join(pluginDir, moduleFileName + ext);
      if (fs.existsSync(filePath)) {
        modulePath = filePath;
        break;
      }
    }

    if (!modulePath) {
      console.warn(`[PluginScanner] No module file found for plugin: ${pluginName} (expected: ${pluginDir}/${moduleFileName}.ts)`);
      return null;
    }

    try {
      const moduleExports = this.loadModule(modulePath);
      const moduleClassName = this.toPascalCase(pluginName) + 'Module';

      let pluginModule: Type<any> | null = null;

      if (moduleExports[moduleClassName]) {
        pluginModule = moduleExports[moduleClassName];
      } else {
        for (const key of Object.keys(moduleExports)) {
          if (key.endsWith('Module')) {
            pluginModule = moduleExports[key];
            console.log(`[PluginScanner] Using alternate module name ${key} for plugin ${pluginName}`);
            break;
          }
        }
      }

      if (!pluginModule) {
        console.warn(`[PluginScanner] Module class not found in ${modulePath} (tried: ${moduleClassName})`);
        return null;
      }

      const config = this.extractPluginConfig(pluginName, pluginDir);

      console.log(`[PluginScanner] ✓ Discovered plugin: ${pluginName} (${moduleClassName})`);

      return {
        name: pluginName,
        modulePath,
        module: pluginModule,
        moduleName: moduleClassName,
        config,
      };
    } catch (error) {
      console.error(`[PluginScanner] ✗ Failed to load plugin ${pluginName}:`, (error as Error).message);
      return null;
    }
  }

  private loadModule(modulePath: string): any {
    let requiredModule: any;

    try {
      requiredModule = require(modulePath);
    } catch (error) {
      const tsNode = require('ts-node');
      if (tsNode && !tsNode.register) {
        tsNode.register({
          transpileOnly: true,
          compilerOptions: {
            module: 'CommonJS',
          },
        });
      }
      requiredModule = require(modulePath);
    }

    return requiredModule;
  }

  private extractPluginConfig(pluginName: string, pluginDir: string): Partial<PluginConfig> {
    const config: Partial<PluginConfig> = {
      name: pluginName,
      enabled: true,
      priority: 999,
      dependencies: [],
    };

    const packageJsonPath = path.join(pluginDir, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
        config.metadata = {
          version: packageJson.version,
          description: packageJson.description,
          author: packageJson.author,
        };
      } catch (e) {
        // Ignore
      }
    }

    return config;
  }

  private toPascalCase(str: string): string {
    return str
      .split(/[-_]/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join('');
  }

  clearCache(): void {
    this.cachedPlugins = null;
    this.cachedModuleMap = null;
  }

  getPluginsDir(): string {
    return this.pluginsDir;
  }
}

export const pluginScanner = PluginScannerService.getInstance();
