import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
  PluginConfig,
  PluginsConfig,
} from './plugins.config';

describe('plugins.config', () => {
  const originalPluginsConfig = { ...pluginsConfig };

  afterEach(() => {
    Object.assign(pluginsConfig, originalPluginsConfig);
  });

  describe('pluginsConfig structure', () => {
    it('should have cms plugin configured', () => {
      expect(pluginsConfig.cms).toBeDefined();
      expect(pluginsConfig.cms.name).toBe('cms');
      expect(pluginsConfig.cms.enabled).toBeDefined();
      expect(pluginsConfig.cms.priority).toBeDefined();
      expect(pluginsConfig.cms.dependencies).toBeDefined();
      expect(pluginsConfig.cms.metadata).toBeDefined();
    });

    it('should have member plugin configured', () => {
      expect(pluginsConfig.member).toBeDefined();
      expect(pluginsConfig.member.name).toBe('member');
      expect(pluginsConfig.member.enabled).toBeDefined();
    });

    it('should have correct metadata for cms plugin', () => {
      expect(pluginsConfig.cms.metadata).toEqual({
        version: '1.0.0',
        description: 'Content Management System Plugin',
        author: 'Plugin Registry',
      });
    });

    it('should have correct metadata for member plugin', () => {
      expect(pluginsConfig.member.metadata).toEqual({
        version: '1.0.0',
        description: 'Member Management System Plugin',
        author: 'Plugin Registry',
      });
    });

    it('should have correct priorities', () => {
      expect(pluginsConfig.cms.priority).toBe(10);
      expect(pluginsConfig.member.priority).toBe(20);
    });

    it('should have empty dependencies array', () => {
      expect(pluginsConfig.cms.dependencies).toEqual([]);
      expect(pluginsConfig.member.dependencies).toEqual([]);
    });
  });

  describe('isPluginEnabled', () => {
    it('should return true when plugin is enabled', () => {
      pluginsConfig.cms.enabled = true;
      const result = isPluginEnabled('cms');
      expect(result).toBe(true);
    });

    it('should return false when plugin is disabled', () => {
      pluginsConfig.member.enabled = false;
      const result = isPluginEnabled('member');
      expect(result).toBe(false);
    });

    it('should return false when plugin does not exist', () => {
      const result = isPluginEnabled('nonexistent-plugin');
      expect(result).toBe(false);
    });

    it('should handle plugin with no config correctly', () => {
      const result = isPluginEnabled('random-name');
      expect(result).toBe(false);
    });
  });

  describe('getPluginConfig', () => {
    it('should return config for existing plugin', () => {
      const result = getPluginConfig('cms');
      expect(result).toBeDefined();
      expect(result?.name).toBe('cms');
      expect(result?.enabled).toBe(pluginsConfig.cms.enabled);
      expect(result?.priority).toBe(pluginsConfig.cms.priority);
    });

    it('should return undefined for non-existent plugin', () => {
      const result = getPluginConfig('nonexistent-plugin');
      expect(result).toBeUndefined();
    });

    it('should return complete config including metadata', () => {
      const result = getPluginConfig('cms');
      expect(result?.metadata).toBeDefined();
      expect(result?.metadata?.version).toBe('1.0.0');
    });

    it('should return complete config including dependencies', () => {
      const result = getPluginConfig('member');
      expect(result?.dependencies).toBeDefined();
      expect(Array.isArray(result?.dependencies)).toBe(true);
    });
  });

  describe('getEnabledPlugins', () => {
    it('should return list of enabled plugins', () => {
      pluginsConfig.cms.enabled = true;
      pluginsConfig.member.enabled = true;

      const result = getEnabledPlugins();

      expect(result).toContain('cms');
      expect(result).toContain('member');
      expect(Array.isArray(result)).toBe(true);
    });

    it('should exclude disabled plugins', () => {
      pluginsConfig.cms.enabled = true;
      pluginsConfig.member.enabled = false;

      const result = getEnabledPlugins();

      expect(result).toContain('cms');
      expect(result).not.toContain('member');
    });

    it('should return empty array when no plugins are enabled', () => {
      pluginsConfig.cms.enabled = false;
      pluginsConfig.member.enabled = false;

      const result = getEnabledPlugins();

      expect(result).toEqual([]);
    });

    it('should sort plugins by priority', () => {
      pluginsConfig.cms.enabled = true;
      pluginsConfig.member.enabled = true;

      const result = getEnabledPlugins();

      const cmsIndex = result.indexOf('cms');
      const memberIndex = result.indexOf('member');

      expect(cmsIndex).toBeLessThan(memberIndex);
      expect(pluginsConfig.cms.priority).toBeLessThan(pluginsConfig.member.priority);
    });

    it('should handle plugins with same priority correctly', () => {
      pluginsConfig.cms.enabled = true;
      pluginsConfig.member.enabled = true;

      const result = getEnabledPlugins();

      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('getAllPluginsConfig', () => {
    it('should return a copy of pluginsConfig', () => {
      const result = getAllPluginsConfig();

      expect(result).toEqual(pluginsConfig);
      expect(result).not.toBe(pluginsConfig);
    });

    it('should contain all plugins', () => {
      const result = getAllPluginsConfig();

      expect(result.cms).toBeDefined();
      expect(result.member).toBeDefined();
    });

    it('should allow modifications without affecting original', () => {
      const result = getAllPluginsConfig();
      result.cms.enabled = false;

      expect(result.cms.enabled).toBe(false);
      expect(pluginsConfig.cms.enabled).not.toBe(false);
    });
  });

  describe('PluginConfig interface', () => {
    it('should have all required properties', () => {
      const pluginConfig: PluginConfig = {
        name: 'test-plugin',
        enabled: true,
        priority: 10,
        dependencies: ['other-plugin'],
        metadata: {
          version: '1.0.0',
          description: 'Test plugin',
          author: 'Test Author',
        },
      };

      expect(pluginConfig.name).toBe('test-plugin');
      expect(pluginConfig.enabled).toBe(true);
      expect(pluginConfig.priority).toBe(10);
      expect(pluginConfig.dependencies).toEqual(['other-plugin']);
      expect(pluginConfig.metadata).toBeDefined();
    });

    it('should work with minimal required properties', () => {
      const pluginConfig: PluginConfig = {
        name: 'minimal-plugin',
        enabled: true,
      };

      expect(pluginConfig.name).toBe('minimal-plugin');
      expect(pluginConfig.enabled).toBe(true);
    });
  });

  describe('PluginsConfig interface', () => {
    it('should allow arbitrary plugin names as keys', () => {
      const config: PluginsConfig = {
        'my-custom-plugin': {
          name: 'my-custom-plugin',
          enabled: true,
        },
        cms: {
          name: 'cms',
          enabled: true,
          priority: 10,
        },
      };

      expect(config['my-custom-plugin']).toBeDefined();
      expect(config.cms).toBeDefined();
    });

    it('should have string keys and PluginConfig values', () => {
      const config: PluginsConfig = {
        plugin1: {
          name: 'plugin1',
          enabled: false,
          priority: 100,
        },
      };

      expect(typeof config.plugin1.name).toBe('string');
      expect(typeof config.plugin1.enabled).toBe('boolean');
      expect(typeof config.plugin1.priority).toBe('number');
    });
  });

  describe('edge cases', () => {
    it('should handle plugin without config property', () => {
      const result = isPluginEnabled('nonexistent');
      expect(result).toBe(false);
    });

    it('should return undefined for undefined config access', () => {
      const result = getPluginConfig('undefined-plugin');
      expect(result).toBeUndefined();
    });

    it('should handle null-like values in config', () => {
      const config: PluginConfig = {
        name: 'test',
        enabled: true,
        priority: undefined,
        dependencies: undefined,
      };

      expect(config.name).toBe('test');
      expect(config.enabled).toBe(true);
    });
  });
});
