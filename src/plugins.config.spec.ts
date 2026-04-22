import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
  PluginConfig,
  PluginsConfig,
  setPluginEnabled,
  updatePluginConfig,
  createPluginConfig,
  deletePluginConfig,
  resetPluginsConfig,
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

  describe('setPluginEnabled', () => {
    beforeEach(() => {
      resetPluginsConfig();
    });

    it('should enable a disabled plugin', () => {
      pluginsConfig.cms.enabled = false;

      const result = setPluginEnabled('cms', true);

      expect(result).not.toBeNull();
      expect(result?.enabled).toBe(true);
      expect(isPluginEnabled('cms')).toBe(true);
    });

    it('should disable an enabled plugin', () => {
      pluginsConfig.cms.enabled = true;

      const result = setPluginEnabled('cms', false);

      expect(result).not.toBeNull();
      expect(result?.enabled).toBe(false);
      expect(isPluginEnabled('cms')).toBe(false);
    });

    it('should return null for non-existent plugin', () => {
      const result = setPluginEnabled('non-existent-plugin', true);

      expect(result).toBeNull();
    });

    it('should return a copy of the config', () => {
      const result = setPluginEnabled('cms', true);

      expect(result).not.toBe(pluginsConfig.cms);
      expect(result).toEqual(pluginsConfig.cms);
    });
  });

  describe('updatePluginConfig', () => {
    beforeEach(() => {
      resetPluginsConfig();
    });

    it('should update multiple fields', () => {
      const updates: Partial<PluginConfig> = {
        priority: 50,
        enabled: false,
        metadata: {
          version: '2.0.0',
          description: 'Updated description',
        },
      };

      const result = updatePluginConfig('cms', updates);

      expect(result).not.toBeNull();
      expect(result?.priority).toBe(50);
      expect(result?.enabled).toBe(false);
      expect(result?.metadata?.version).toBe('2.0.0');
      expect(result?.metadata?.description).toBe('Updated description');
    });

    it('should update single field', () => {
      const result = updatePluginConfig('cms', { priority: 99 });

      expect(result?.priority).toBe(99);
      expect(result?.enabled).toBe(pluginsConfig.cms.enabled);
    });

    it('should return null for non-existent plugin', () => {
      const result = updatePluginConfig('non-existent-plugin', { enabled: true });

      expect(result).toBeNull();
    });

    it('should return a copy of the updated config', () => {
      const result = updatePluginConfig('cms', { priority: 30 });

      expect(result).not.toBe(pluginsConfig.cms);
      expect(result).toEqual(pluginsConfig.cms);
    });
  });

  describe('createPluginConfig', () => {
    beforeEach(() => {
      resetPluginsConfig();
    });

    it('should create a new plugin', () => {
      const newPlugin: PluginConfig = {
        name: 'analytics',
        enabled: true,
        priority: 15,
        dependencies: [],
        metadata: {
          version: '1.0.0',
          description: 'Analytics plugin',
          author: 'Team',
        },
      };

      const result = createPluginConfig('analytics', newPlugin);

      expect(result).toEqual(newPlugin);
      expect(getPluginConfig('analytics')).toBeDefined();
      expect(getPluginConfig('analytics')?.name).toBe('analytics');
    });

    it('should overwrite existing plugin', () => {
      const originalCms = { ...pluginsConfig.cms };
      const newConfig: PluginConfig = {
        name: 'cms',
        enabled: false,
        priority: 100,
      };

      const result = createPluginConfig('cms', newConfig);

      expect(result).toEqual(newConfig);
      expect(result).not.toEqual(originalCms);
    });

    it('should store a copy of the config', () => {
      const newPlugin: PluginConfig = {
        name: 'test-plugin',
        enabled: true,
        priority: 1,
      };

      const result = createPluginConfig('test-plugin', newPlugin);
      newPlugin.enabled = false;

      expect(result.enabled).toBe(true);
      expect(pluginsConfig['test-plugin'].enabled).toBe(true);
    });
  });

  describe('deletePluginConfig', () => {
    beforeEach(() => {
      resetPluginsConfig();
    });

    it('should delete an existing plugin', () => {
      expect(getPluginConfig('cms')).toBeDefined();

      const result = deletePluginConfig('cms');

      expect(result).toBe(true);
      expect(getPluginConfig('cms')).toBeUndefined();
    });

    it('should return false for non-existent plugin', () => {
      const result = deletePluginConfig('non-existent-plugin');

      expect(result).toBe(false);
    });

    it('should allow deletion without affecting other plugins', () => {
      deletePluginConfig('cms');

      expect(getPluginConfig('cms')).toBeUndefined();
      expect(getPluginConfig('member')).toBeDefined();
    });
  });

  describe('resetPluginsConfig', () => {
    it('should reset to initial state', () => {
      pluginsConfig.cms.enabled = false;
      pluginsConfig.member.priority = 999;
      createPluginConfig('analytics', { name: 'analytics', enabled: true, priority: 50 });

      resetPluginsConfig();

      expect(pluginsConfig.cms.enabled).toBe(true);
      expect(pluginsConfig.member.priority).toBe(20);
      expect(getPluginConfig('analytics')).toBeUndefined();
    });

    it('should create deep copies on reset', () => {
      pluginsConfig.cms.metadata!.version = 'modified';

      resetPluginsConfig();

      expect(pluginsConfig.cms.metadata!.version).toBe('1.0.0');
    });
  });
});
