import {
  DependencyResolver,
  PluginDependencyConfig,
  DependencyError,
  PluginDependencyResolutionError,
  validatePluginDependencies,
  MinHeap,
} from './dependency-resolver.service';

describe('MinHeap', () => {
  it('should create an empty heap', () => {
    const heap = new MinHeap<number>((a, b) => a - b);
    expect(heap.isEmpty()).toBe(true);
    expect(heap.size).toBe(0);
  });

  it('should push and pop elements in sorted order', () => {
    const heap = new MinHeap<number>((a, b) => a - b);

    heap.push(3);
    heap.push(1);
    heap.push(2);

    expect(heap.size).toBe(3);
    expect(heap.peek()).toBe(1);

    expect(heap.pop()).toBe(1);
    expect(heap.pop()).toBe(2);
    expect(heap.pop()).toBe(3);
    expect(heap.pop()).toBeUndefined();
  });

  it('should work with objects and custom comparator', () => {
    type Item = { priority: number; name: string };
    const heap = new MinHeap<Item>((a, b) => a.priority - b.priority);

    heap.push({ priority: 3, name: 'c' });
    heap.push({ priority: 1, name: 'a' });
    heap.push({ priority: 2, name: 'b' });

    expect(heap.pop()?.name).toBe('a');
    expect(heap.pop()?.name).toBe('b');
    expect(heap.pop()?.name).toBe('c');
  });

  it('should handle interleaved push and pop operations', () => {
    const heap = new MinHeap<number>((a, b) => a - b);

    heap.push(5);
    heap.push(3);
    expect(heap.pop()).toBe(3);

    heap.push(1);
    heap.push(4);
    expect(heap.pop()).toBe(1);
    expect(heap.pop()).toBe(4);
    expect(heap.pop()).toBe(5);
  });

  it('should return undefined when popping from empty heap', () => {
    const heap = new MinHeap<number>((a, b) => a - b);
    expect(heap.pop()).toBeUndefined();
    expect(heap.peek()).toBeUndefined();
  });

  it('should work with negative numbers', () => {
    const heap = new MinHeap<number>((a, b) => a - b);

    heap.push(-1);
    heap.push(-3);
    heap.push(-2);

    expect(heap.pop()).toBe(-3);
    expect(heap.pop()).toBe(-2);
    expect(heap.pop()).toBe(-1);
  });

  it('should convert to array', () => {
    const heap = new MinHeap<number>((a, b) => a - b);

    heap.push(3);
    heap.push(1);
    heap.push(2);

    const arr = heap.toArray();
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(3);
  });
});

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

  describe('circular dependencies (Tarjan algorithm)', () => {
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

    it('should report each cycle only once (Tarjan algorithm guarantee)', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: ['b'] },
        { name: 'b', enabled: true, priority: 2, dependencies: ['a', 'c'] },
        { name: 'c', enabled: true, priority: 3, dependencies: ['b'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(1);
      expect(result.validationErrors[0].type).toBe('CIRCULAR_DEPENDENCY');

      const cyclePath = result.validationErrors[0].cyclePath!;
      expect(cyclePath).toContain('a');
      expect(cyclePath).toContain('b');
      expect(cyclePath).toContain('c');
    });

    it('should detect multiple separate cycles', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 1, dependencies: ['b'] },
        { name: 'b', enabled: true, priority: 2, dependencies: ['a'] },
        { name: 'x', enabled: true, priority: 3, dependencies: ['y'] },
        { name: 'y', enabled: true, priority: 4, dependencies: ['x'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(2);

      const cyclePaths = result.validationErrors.map(e => e.cyclePath);
      const allNodes = cyclePaths.flat();
      expect(allNodes).toContain('a');
      expect(allNodes).toContain('b');
      expect(allNodes).toContain('x');
      expect(allNodes).toContain('y');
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

  describe('edge case: single plugin depended on by multiple plugins', () => {
    it('should load dependency first, then dependents by priority', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: true, priority: 50, dependencies: [] },
        { name: 'analytics', enabled: true, priority: 3, dependencies: ['core'] },
        { name: 'auth', enabled: true, priority: 1, dependencies: ['core'] },
        { name: 'cms', enabled: true, priority: 2, dependencies: ['core'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);

      const coreIndex = result.sortedPlugins.indexOf('core');
      const authIndex = result.sortedPlugins.indexOf('auth');
      const cmsIndex = result.sortedPlugins.indexOf('cms');
      const analyticsIndex = result.sortedPlugins.indexOf('analytics');

      expect(coreIndex).toBe(0);
      expect(authIndex).toBeLessThan(cmsIndex);
      expect(cmsIndex).toBeLessThan(analyticsIndex);
    });

    it('should handle deep dependency chain with multiple branches', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'db', enabled: true, priority: 100, dependencies: [] },
        { name: 'cache', enabled: true, priority: 99, dependencies: [] },
        { name: 'core', enabled: true, priority: 50, dependencies: ['db', 'cache'] },
        { name: 'auth', enabled: true, priority: 1, dependencies: ['core'] },
        { name: 'user', enabled: true, priority: 2, dependencies: ['auth'] },
        { name: 'product', enabled: true, priority: 3, dependencies: ['core'] },
        { name: 'order', enabled: true, priority: 4, dependencies: ['product', 'user'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);

      const dbIndex = result.sortedPlugins.indexOf('db');
      const cacheIndex = result.sortedPlugins.indexOf('cache');
      const coreIndex = result.sortedPlugins.indexOf('core');
      const authIndex = result.sortedPlugins.indexOf('auth');
      const userIndex = result.sortedPlugins.indexOf('user');
      const productIndex = result.sortedPlugins.indexOf('product');
      const orderIndex = result.sortedPlugins.indexOf('order');

      expect(dbIndex).toBeLessThan(coreIndex);
      expect(cacheIndex).toBeLessThan(coreIndex);
      expect(coreIndex).toBeLessThan(authIndex);
      expect(authIndex).toBeLessThan(userIndex);
      expect(coreIndex).toBeLessThan(productIndex);
      expect(productIndex).toBeLessThan(orderIndex);
      expect(userIndex).toBeLessThan(orderIndex);
    });

    it('should handle same priority for plugins depending on same dependency', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'core', enabled: true, priority: 1, dependencies: [] },
        { name: 'plugin-a', enabled: true, priority: 5, dependencies: ['core'] },
        { name: 'plugin-b', enabled: true, priority: 5, dependencies: ['core'] },
        { name: 'plugin-c', enabled: true, priority: 5, dependencies: ['core'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);

      const coreIndex = result.sortedPlugins.indexOf('core');
      const aIndex = result.sortedPlugins.indexOf('plugin-a');
      const bIndex = result.sortedPlugins.indexOf('plugin-b');
      const cIndex = result.sortedPlugins.indexOf('plugin-c');

      expect(coreIndex).toBe(0);
      expect(aIndex).toBeGreaterThan(coreIndex);
      expect(bIndex).toBeGreaterThan(coreIndex);
      expect(cIndex).toBeGreaterThan(coreIndex);
    });

    it('should load plugins when all dependencies of a plugin are available', () => {
      const plugins: PluginDependencyConfig[] = [
        { name: 'a', enabled: true, priority: 3, dependencies: [] },
        { name: 'b', enabled: true, priority: 2, dependencies: [] },
        { name: 'c', enabled: true, priority: 1, dependencies: [] },
        { name: 'd', enabled: true, priority: 4, dependencies: ['a', 'b', 'c'] },
      ];

      const result = DependencyResolver.resolveDependencies(plugins);

      expect(result.validationErrors).toHaveLength(0);
      expect(result.sortedPlugins.slice(0, 3)).toEqual(['c', 'b', 'a']);
      expect(result.sortedPlugins[3]).toBe('d');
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
