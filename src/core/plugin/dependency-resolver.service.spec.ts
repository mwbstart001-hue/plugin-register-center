import {
  DependencyResolver,
  PluginDependencyConfig,
  DependencyError,
  PluginDependencyResolutionError,
  validatePluginDependencies,
} from './dependency-resolver.service';

describe('DependencyResolver', () => {
  describe('normal dependency chain', () => {
    it('should resolve dependencies in topological order', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: true, priority: 1, dependencies: [] },
        { name: 'auth', enabled: true, priority: 2, dependencies: ['core'] },
        { name: 'cms', enabled: true, priority: 3, dependencies: ['auth'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['core', 'auth', 'cms']);
    });

    it('should sort by priority when no dependencies', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'analytics', enabled: true, priority: 3, dependencies: [] },
        { name: 'cms', enabled: true, priority: 1, dependencies: [] },
        { name: 'member', enabled: true, priority: 2, dependencies: [] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['cms', 'member', 'analytics']);
    });

    it('should sort by dependency first, then by priority', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: true, priority: 10, dependencies: [] },
        { name: 'auth', enabled: true, priority: 1, dependencies: ['core'] },
        { name: 'cms', enabled: true, priority: 2, dependencies: ['auth'] },
        { name: 'member', enabled: true, priority: 5, dependencies: ['core'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);

      const coreIndex = result.sortedPlugins.indexOf('core');
      const authIndex = result.sortedPlugins.indexOf('auth');
      const memberIndex = result.sortedPlugins.indexOf('member');
      const cmsIndex = result.sortedPlugins.indexOf('cms');

      expect(coreIndex).toBeLessThan(authIndex);
      expect(coreIndex).toBeLessThan(memberIndex);
      expect(authIndex).toBeLessThan(cmsIndex);
      expect(authIndex).toBeLessThan(memberIndex);
    });

    it('should skip disabled plugins and their dependents', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: false, priority: 1, dependencies: [] },
        { name: 'disabled-dep', enabled: false, priority: 2, dependencies: ['core'] },
        { name: 'independent', enabled: true, priority: 3, dependencies: [] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['independent']);
    });
  });

  describe('missing dependencies', () => {
    it('should detect missing dependency', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'cms', enabled: true, priority: 1, dependencies: ['non-existent'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('MISSING_DEPENDENCY');
      expect(result.validationErrors[0].plugin).toBe('cms');
      expect(result.validationErrors[0].dependency).toBe('non-existent');
      expect(result.sortedPlugins).toHaveLength(0);
    });

    it('should detect multiple missing dependencies', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'cms', enabled: true, priority: 1, dependencies: ['auth', 'core'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(2);
      const missingDeps = result.validationErrors.map(e => e.dependency);
      expect(missingDeps).toContain('auth');
      expect(missingDeps).toContain('core');
    });
  });

  describe('disabled dependencies', () => {
    it('should detect dependency on disabled plugin', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: false, priority: 1, dependencies: [] },
        { name: 'cms', enabled: true, priority: 2, dependencies: ['core'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('DISABLED_DEPENDENCY');
      expect(result.validationErrors[0].plugin).toBe('cms');
      expect(result.validationErrors[0].dependency).toBe('core');
    });

    it('should ignore disabled plugin that is not depended upon', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'disabled', enabled: false, priority: 1, dependencies: [] },
        { name: 'cms', enabled: true, priority: 2, dependencies: [] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['cms']);
    });
  });

  describe('circular dependencies', () => {
    it('should detect direct circular dependency (A → B → A)', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: ['b'] },
        { name: 'b', enabled: true, priority: 2, dependencies: ['a'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('CIRCULAR_DEPENDENCY');
      expect(result.validationErrors[0].cyclePath).toBeDefined();

      const cyclePath = result.validationErrors[0].cyclePath!;
      expect(cyclePath).toContain('a');
      expect(cyclePath).toContain('b');
    });

    it('should detect indirect circular dependency (A → B → C → A)', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: ['b'] },
        { name: 'b', enabled: true, priority: 2, dependencies: ['c'] },
        { name: 'c', enabled: true, priority: 3, dependencies: ['a'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('CIRCULAR_DEPENDENCY');

      const cyclePath = result.validationErrors[0].cyclePath!;
      expect(cyclePath).toContain('a');
      expect(cyclePath).toContain('b');
      expect(cyclePath).toContain('c');
    });

    it('should detect self-dependency (A → A)', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: ['a'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('CIRCULAR_DEPENDENCY');
      expect(result.validationErrors[0].cyclePath).toEqual(['a']);
    });
  });

  describe('complex scenarios', () => {
    it('should handle plugin with multiple dependencies', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: true, priority: 1, dependencies: [] },
        { name: 'auth', enabled: true, priority: 2, dependencies: ['core'] },
        { name: 'utils', enabled: true, priority: 3, dependencies: ['core'] },
        { name: 'cms', enabled: true, priority: 4, dependencies: ['auth', 'utils'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);

      const coreIndex = result.sortedPlugins.indexOf('core');
      const authIndex = result.sortedPlugins.indexOf('auth');
      const utilsIndex = result.sortedPlugins.indexOf('utils');
      const cmsIndex = result.sortedPlugins.indexOf('cms');

      expect(coreIndex).toBeLessThan(authIndex);
      expect(coreIndex).toBeLessThan(utilsIndex);
      expect(authIndex).toBeLessThan(cmsIndex);
      expect(utilsIndex).toBeLessThan(cmsIndex);
    });

    it('should detect multiple types of errors in one pass', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: false, priority: 1, dependencies: [] },
        { name: 'a', enabled: true, priority: 2, dependencies: ['core', 'non-existent'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('validatePluginDependencies function', () => {
    it('should work as an alias for DependencyResolver.resolveDependencies', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: [] },
      ];

      const result = validatePluginDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['a']);
    });
  });

  describe('PluginDependencyResolutionError', () => {
    it('should create error with message and errors', () => {
      const errors: DependencyError[] = [
        {
          type: 'MISSING_DEPENDENCY',
          plugin: 'cms',
          dependency: 'auth',
          message: 'Plugin "cms" depends on missing plugin "auth"',
        },
      ];

      const error = new PluginDependencyResolutionError(errors);

      expect(error.message).toContain('dependency resolution failed');
      expect(error.errors).toEqual(errors);
      expect(error.name).toBe('PluginDependencyResolutionError');
    });

    it('should provide helper methods to filter errors', () => {
      const errors: DependencyError[] = [
        {
          type: 'MISSING_DEPENDENCY',
          plugin: 'a',
          dependency: 'missing',
          message: 'Missing',
        },
        {
          type: 'DISABLED_DEPENDENCY',
          plugin: 'b',
          dependency: 'disabled',
          message: 'Disabled',
        },
        {
          type: 'CIRCULAR_DEPENDENCY',
          plugin: 'c',
          cyclePath: ['c', 'd'],
          message: 'Circular',
        },
      ];

      const error = new PluginDependencyResolutionError(errors);

      expect(error.getMissingDependencies()).toHaveLength(1);
      expect(error.getDisabledDependencies()).toHaveLength(1);
      expect(error.getCircularDependencies()).toHaveLength(1);
    });
  });

  describe('priority default handling', () => {
    it('should use default priority 999 when not specified', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'high-priority', enabled: true, priority: 1, dependencies: [] },
        { name: 'default-priority', enabled: true, dependencies: [] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['high-priority', 'default-priority']);
    });
  });

  describe('empty dependencies array', () => {
    it('should handle empty dependencies array correctly', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: [] },
        { name: 'b', enabled: true, priority: 2, dependencies: [] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['a', 'b']);
    });

    it('should handle undefined dependencies correctly', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1 },
        { name: 'b', enabled: true, priority: 2 },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins).toEqual(['a', 'b']);
    });
  });
});
