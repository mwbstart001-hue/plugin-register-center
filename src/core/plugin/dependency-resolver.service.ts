export interface PluginDependencyConfig {
  name: string;
  enabled: boolean;
  priority?: number;
  dependencies?: string[];
}

export interface DependencyResolutionResult {
  sortedPlugins: string[];
  validationErrors: DependencyError[];
}

export interface DependencyError {
  type: 'MISSING_DEPENDENCY' | 'DISABLED_DEPENDENCY' | 'CIRCULAR_DEPENDENCY';
  plugin: string;
  dependency?: string;
  cyclePath?: string[];
  message: string;
}

export class DependencyResolver {
  private plugins: Map<string, PluginDependencyConfig>;

  constructor(plugins: PluginDependencyConfig[]) {
    this.plugins = new Map();
    for (const plugin of plugins) {
      this.plugins.set(plugin.name, plugin);
    }
  }

  resolve(): DependencyResolutionResult {
    const errors: DependencyError[] = [];

    errors.push(...this.validateDependencies());

    if (errors.length > 0) {
      return {
        sortedPlugins: [],
        validationErrors: errors,
      };
    }

    const cycleErrors = this.detectCircularDependencies();
    if (cycleErrors.length > 0) {
      return {
        sortedPlugins: [],
        validationErrors: cycleErrors,
      };
    }

    const sortedPlugins = this.topologicalSort();

    return {
      sortedPlugins,
      validationErrors: [],
    };
  }

  private validateDependencies(): DependencyError[] {
    const errors: DependencyError[] = [];

    for (const [pluginName, config] of this.plugins.entries()) {
      if (!config.enabled) {
        continue;
      }

      const dependencies = config.dependencies || [];

      for (const depName of dependencies) {
        const depConfig = this.plugins.get(depName);

        if (!depConfig) {
          errors.push({
            type: 'MISSING_DEPENDENCY',
            plugin: pluginName,
            dependency: depName,
            message: `Plugin "${pluginName}" depends on missing plugin "${depName}"`,
          });
        } else if (!depConfig.enabled) {
          errors.push({
            type: 'DISABLED_DEPENDENCY',
            plugin: pluginName,
            dependency: depName,
            message: `Plugin "${pluginName}" depends on disabled plugin "${depName}"`,
          });
        }
      }
    }

    return errors;
  }

  private detectCircularDependencies(): DependencyError[] {
    const errors: DependencyError[] = [];
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const enabledPlugins = Array.from(this.plugins.values())
      .filter(p => p.enabled)
      .map(p => p.name);

    for (const pluginName of enabledPlugins) {
      if (!visited.has(pluginName)) {
        const cyclePath = this.dfsCycleDetection(
          pluginName,
          visited,
          recursionStack,
          [],
        );

        if (cyclePath) {
          errors.push({
            type: 'CIRCULAR_DEPENDENCY',
            plugin: cyclePath[0],
            cyclePath: [...cyclePath],
            message: `Circular dependency detected: ${cyclePath.join(' → ')} → ${cyclePath[0]}`,
          });
        }
      }
    }

    return errors;
  }

  private dfsCycleDetection(
    pluginName: string,
    visited: Set<string>,
    recursionStack: Set<string>,
    path: string[],
  ): string[] | null {
    const config = this.plugins.get(pluginName);
    if (!config || !config.enabled) {
      return null;
    }

    visited.add(pluginName);
    recursionStack.add(pluginName);
    path.push(pluginName);

    const dependencies = config.dependencies || [];

    for (const depName of dependencies) {
      if (!visited.has(depName)) {
        const cycle = this.dfsCycleDetection(
          depName,
          visited,
          recursionStack,
          path,
        );
        if (cycle) {
          return cycle;
        }
      } else if (recursionStack.has(depName)) {
        const cycleStartIndex = path.indexOf(depName);
        return path.slice(cycleStartIndex);
      }
    }

    recursionStack.delete(pluginName);
    path.pop();
    return null;
  }

  private topologicalSort(): string[] {
    const inDegree = new Map<string, number>();
    const reverseAdjacency = new Map<string, string[]>();

    const enabledPlugins = Array.from(this.plugins.values()).filter(p => p.enabled);

    for (const plugin of enabledPlugins) {
      inDegree.set(plugin.name, 0);
      reverseAdjacency.set(plugin.name, []);
    }

    for (const plugin of enabledPlugins) {
      const dependencies = plugin.dependencies || [];
      for (const depName of dependencies) {
        const depConfig = this.plugins.get(depName);
        if (depConfig && depConfig.enabled) {
          const current = inDegree.get(plugin.name) || 0;
          inDegree.set(plugin.name, current + 1);

          const revEdges = reverseAdjacency.get(depName) || [];
          revEdges.push(plugin.name);
          reverseAdjacency.set(depName, revEdges);
        }
      }
    }

    const priorityQueue: { name: string; priority: number }[] = [];

    for (const plugin of enabledPlugins) {
      const degree = inDegree.get(plugin.name) || 0;
      if (degree === 0) {
        priorityQueue.push({
          name: plugin.name,
          priority: plugin.priority ?? 999,
        });
      }
    }

    priorityQueue.sort((a, b) => a.priority - b.priority);

    const sortedPlugins: string[] = [];

    while (priorityQueue.length > 0) {
      const { name } = priorityQueue.shift()!;
      sortedPlugins.push(name);

      const dependents = reverseAdjacency.get(name) || [];

      for (const dependent of dependents) {
        const degree = (inDegree.get(dependent) || 0) - 1;
        inDegree.set(dependent, degree);

        if (degree === 0) {
          const depConfig = this.plugins.get(dependent);
          priorityQueue.push({
            name: dependent,
            priority: depConfig?.priority ?? 999,
          });
          priorityQueue.sort((a, b) => a.priority - b.priority);
        }
      }
    }

    return sortedPlugins;
  }

  static resolveDependencies(
    plugins: PluginDependencyConfig[],
  ): DependencyResolutionResult {
    const resolver = new DependencyResolver(plugins);
    return resolver.resolve();
  }
}

export function validatePluginDependencies(
  plugins: PluginDependencyConfig[],
): DependencyResolutionResult {
  return DependencyResolver.resolveDependencies(plugins);
}

export class PluginDependencyResolutionError extends Error {
  public readonly errors: DependencyError[];

  constructor(errors: DependencyError[]) {
    const message = `Plugin dependency resolution failed: ${errors.length} error(s) found`;
    super(message);
    this.name = 'PluginDependencyResolutionError';
    this.errors = errors;
  }

  getMissingDependencies(): DependencyError[] {
    return this.errors.filter(e => e.type === 'MISSING_DEPENDENCY');
  }

  getDisabledDependencies(): DependencyError[] {
    return this.errors.filter(e => e.type === 'DISABLED_DEPENDENCY');
  }

  getCircularDependencies(): DependencyError[] {
    return this.errors.filter(e => e.type === 'CIRCULAR_DEPENDENCY');
  }
}
