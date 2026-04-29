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

class MinHeap<T> {
  private heap: T[];
  private compare: (a: T, b: T) => number;

  constructor(compare: (a: T, b: T) => number) {
    this.heap = [];
    this.compare = compare;
  }

  get size(): number {
    return this.heap.length;
  }

  push(value: T): void {
    this.heap.push(value);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): T | undefined {
    if (this.heap.length === 0) {
      return undefined;
    }

    const min = this.heap[0];
    const last = this.heap.pop()!;

    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }

    return min;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);

      if (this.compare(this.heap[index], this.heap[parentIndex]) >= 0) {
        break;
      }

      [this.heap[index], this.heap[parentIndex]] = [
        this.heap[parentIndex],
        this.heap[index],
      ];
      index = parentIndex;
    }
  }

  private bubbleDown(index: number): void {
    const length = this.heap.length;

    while (true) {
      let smallestIndex = index;
      const leftChildIndex = 2 * index + 1;
      const rightChildIndex = 2 * index + 2;

      if (
        leftChildIndex < length &&
        this.compare(this.heap[leftChildIndex], this.heap[smallestIndex]) < 0
      ) {
        smallestIndex = leftChildIndex;
      }

      if (
        rightChildIndex < length &&
        this.compare(this.heap[rightChildIndex], this.heap[smallestIndex]) < 0
      ) {
        smallestIndex = rightChildIndex;
      }

      if (smallestIndex === index) {
        break;
      }

      [this.heap[index], this.heap[smallestIndex]] = [
        this.heap[smallestIndex],
        this.heap[index],
      ];
      index = smallestIndex;
    }
  }

  toArray(): T[] {
    return [...this.heap];
  }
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

    const enabledPlugins = Array.from(this.plugins.values())
      .filter(p => p.enabled)
      .map(p => p.name);

    const indexMap = new Map<string, number>();
    const lowLinkMap = new Map<string, number>();
    const onStack = new Set<string>();
    const stack: string[] = [];
    let index = 0;

    const sccs: string[][] = [];

    const strongConnect = (pluginName: string): void => {
      indexMap.set(pluginName, index);
      lowLinkMap.set(pluginName, index);
      index++;
      stack.push(pluginName);
      onStack.add(pluginName);

      const config = this.plugins.get(pluginName);
      const dependencies = config?.dependencies || [];

      for (const depName of dependencies) {
        const depConfig = this.plugins.get(depName);
        if (!depConfig?.enabled) {
          continue;
        }

        if (!indexMap.has(depName)) {
          strongConnect(depName);
          const newLow = Math.min(
            lowLinkMap.get(pluginName)!,
            lowLinkMap.get(depName)!,
          );
          lowLinkMap.set(pluginName, newLow);
        } else if (onStack.has(depName)) {
          const newLow = Math.min(
            lowLinkMap.get(pluginName)!,
            indexMap.get(depName)!,
          );
          lowLinkMap.set(pluginName, newLow);
        }
      }

      if (lowLinkMap.get(pluginName) === indexMap.get(pluginName)) {
        const component: string[] = [];
        let w: string | undefined;
        do {
          w = stack.pop()!;
          onStack.delete(w);
          component.push(w);
        } while (w !== pluginName);

        sccs.push(component);
      }
    };

    for (const pluginName of enabledPlugins) {
      if (!indexMap.has(pluginName)) {
        strongConnect(pluginName);
      }
    }

    for (const component of sccs) {
      if (component.length > 1) {
        const sortedComponent = this.sortCycleByDependencyOrder(component);
        errors.push({
          type: 'CIRCULAR_DEPENDENCY',
          plugin: sortedComponent[0],
          cyclePath: sortedComponent,
          message: `Circular dependency detected: ${sortedComponent.join(' → ')} → ${sortedComponent[0]}`,
        });
      } else if (component.length === 1) {
        const pluginName = component[0];
        const config = this.plugins.get(pluginName);
        const dependencies = config?.dependencies || [];

        if (dependencies.includes(pluginName)) {
          errors.push({
            type: 'CIRCULAR_DEPENDENCY',
            plugin: pluginName,
            cyclePath: [pluginName],
            message: `Circular dependency detected: ${pluginName} → ${pluginName} (self-dependency)`,
          });
        }
      }
    }

    return errors;
  }

  private sortCycleByDependencyOrder(cycle: string[]): string[] {
    if (cycle.length <= 1) {
      return cycle;
    }

    const cycleSet = new Set(cycle);
    const result: string[] = [];
    const visited = new Set<string>();

    const findOrder = (current: string): boolean => {
      if (visited.has(current)) {
        return false;
      }

      visited.add(current);
      result.push(current);

      const config = this.plugins.get(current);
      const dependencies = config?.dependencies || [];

      for (const depName of dependencies) {
        if (cycleSet.has(depName) && !visited.has(depName)) {
          findOrder(depName);
        }
      }

      return true;
    };

    const startNode = this.findCycleStart(cycle);
    findOrder(startNode);

    return result;
  }

  private findCycleStart(cycle: string[]): string {
    const cycleSet = new Set(cycle);
    const inDegreeInCycle = new Map<string, number>();

    for (const pluginName of cycle) {
      inDegreeInCycle.set(pluginName, 0);
    }

    for (const pluginName of cycle) {
      const config = this.plugins.get(pluginName);
      const dependencies = config?.dependencies || [];

      for (const depName of dependencies) {
        if (cycleSet.has(depName)) {
          const current = inDegreeInCycle.get(depName) || 0;
          inDegreeInCycle.set(depName, current + 1);
        }
      }
    }

    let minInDegree = Infinity;
    let startNode = cycle[0];

    for (const [pluginName, degree] of inDegreeInCycle.entries()) {
      if (degree < minInDegree) {
        minInDegree = degree;
        startNode = pluginName;
      }
    }

    return startNode;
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

    const priorityQueue = new MinHeap<{ name: string; priority: number }>((a, b) => {
      return a.priority - b.priority;
    });

    for (const plugin of enabledPlugins) {
      const degree = inDegree.get(plugin.name) || 0;
      if (degree === 0) {
        priorityQueue.push({
          name: plugin.name,
          priority: plugin.priority ?? 999,
        });
      }
    }

    const sortedPlugins: string[] = [];

    while (!priorityQueue.isEmpty()) {
      const { name } = priorityQueue.pop()!;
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

export { MinHeap };
