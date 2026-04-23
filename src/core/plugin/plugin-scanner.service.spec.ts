import * as fs from 'fs';
import * as path from 'path';
import { PluginScannerService, DiscoveredPlugin } from './plugin-scanner.service';
import { PluginConfig } from './plugin.types';

jest.mock('fs');
jest.mock('path', () => ({
  ...jest.requireActual('path'),
  join: jest.fn(),
}));

describe('PluginScannerService', () => {
  const mockCwd = '/test-project';
  const mockPluginsDir = '/test-project/src/plugins';

  beforeEach(() => {
    jest.clearAllMocks();
    PluginScannerService['instance'] = undefined as any;

    (process.cwd as jest.Mock) = jest.fn().mockReturnValue(mockCwd);
    (path.join as jest.Mock).mockImplementation((...args: string[]) => args.join('/'));
  });

  afterEach(() => {
    PluginScannerService['instance'] = undefined as any;
  });

  describe('singleton pattern', () => {
    it('should return the same instance on multiple calls', () => {
      const instance1 = PluginScannerService.getInstance();
      const instance2 = PluginScannerService.getInstance();

      expect(instance1).toBe(instance2);
    });
  });

  describe('resolvePluginsDir', () => {
    it('should use src/plugins when it exists', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);

      const scanner = PluginScannerService.getInstance();
      const pluginsDir = scanner.getPluginsDir();

      expect(fs.existsSync).toHaveBeenCalled();
      expect(pluginsDir).toContain('src/plugins');
    });

    it('should fall back to dist/plugins when src/plugins does not exist', () => {
      (fs.existsSync as jest.Mock)
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);

      const scanner = PluginScannerService.getInstance();
      const pluginsDir = scanner.getPluginsDir();

      expect(fs.existsSync).toHaveBeenCalledTimes(2);
      expect(pluginsDir).toContain('dist/plugins');
    });
  });

  describe('scanPlugins', () => {
    beforeEach(() => {
      PluginScannerService['instance'] = undefined as any;
    });

    it('should return empty array when plugins directory does not exist', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const scanner = PluginScannerService.getInstance();
      const result = scanner.scanPlugins();

      expect(result).toEqual([]);
    });

    it('should return cached results on subsequent calls', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readdirSync as jest.Mock).mockReturnValue([]);

      const scanner = PluginScannerService.getInstance();
      const result1 = scanner.scanPlugins();
      const result2 = scanner.scanPlugins();

      expect(fs.readdirSync).toHaveBeenCalledTimes(1);
      expect(result1).toBe(result2);
    });

    it('should clear cache when clearCache is called', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readdirSync as jest.Mock).mockReturnValue([]);

      const scanner = PluginScannerService.getInstance();
      scanner.scanPlugins();
      scanner.clearCache();
      scanner.scanPlugins();

      expect(fs.readdirSync).toHaveBeenCalledTimes(2);
    });
  });

  describe('toPascalCase', () => {
    it('should convert kebab-case to PascalCase', () => {
      const scanner = PluginScannerService.getInstance();
      const result = (scanner as any).toPascalCase('my-plugin-name');
      expect(result).toBe('MyPluginName');
    });

    it('should convert snake_case to PascalCase', () => {
      const scanner = PluginScannerService.getInstance();
      const result = (scanner as any).toPascalCase('my_plugin_name');
      expect(result).toBe('MyPluginName');
    });

    it('should handle single word', () => {
      const scanner = PluginScannerService.getInstance();
      const result = (scanner as any).toPascalCase('cms');
      expect(result).toBe('Cms');
    });
  });
});

describe('PluginScannerService integration tests', () => {
  const tempTestDir = path.join(process.cwd(), 'test-plugins-temp');

  beforeAll(() => {
    if (fs.existsSync(tempTestDir)) {
      fs.rmSync(tempTestDir, { recursive: true });
    }
  });

  afterEach(() => {
    if (fs.existsSync(tempTestDir)) {
      fs.rmSync(tempTestDir, { recursive: true });
    }
    PluginScannerService['instance'] = undefined as any;
  });

  it('should extract plugin config correctly', () => {
    const scanner = PluginScannerService.getInstance();

    const pluginDir = '/fake/path';
    const config = (scanner as any).extractPluginConfig('test-plugin', pluginDir);

    expect(config.name).toBe('test-plugin');
    expect(config.enabled).toBe(true);
    expect(config.priority).toBe(999);
    expect(config.dependencies).toEqual([]);
  });
});

describe('DiscoveredPlugin interface', () => {
  it('should be compatible with TypeScript', () => {
    const plugin: DiscoveredPlugin = {
      name: 'test-plugin',
      modulePath: '/test/plugins/test-plugin/test-plugin.module.ts',
      module: class TestModule {},
      moduleName: 'TestModule',
      config: {
        name: 'test-plugin',
        enabled: true,
        priority: 10,
        dependencies: [],
        metadata: {
          version: '1.0.0',
          description: 'Test plugin',
          author: 'Test',
        },
      },
    };

    expect(plugin.name).toBe('test-plugin');
    expect(plugin.moduleName).toBe('TestModule');
    expect(plugin.config?.enabled).toBe(true);
  });

  it('should work with minimal config', () => {
    const plugin: DiscoveredPlugin = {
      name: 'minimal',
      modulePath: '/test/minimal/minimal.module.ts',
      module: class MinimalModule {},
      moduleName: 'MinimalModule',
    };

    expect(plugin.name).toBe('minimal');
    expect(plugin.config).toBeUndefined();
  });
});
