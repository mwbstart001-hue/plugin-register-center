interface CacheEntry<T> {
  value: T;
  createdAt: number;
  lastAccessedAt: number;
  accessCount: number;
}

export class TTLCache<T> {
  private readonly cache = new Map<string, CacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly maxSize: number;
  private readonly evictStrategy: 'lru' | 'fifo' = 'lru';

  constructor(options: {
    ttlMs: number;
    maxSize: number;
    evictStrategy?: 'lru' | 'fifo';
  }) {
    this.ttlMs = options.ttlMs;
    this.maxSize = options.maxSize;
    if (options.evictStrategy) {
      this.evictStrategy = options.evictStrategy;
    }
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) {
      return undefined;
    }

    if (this.isExpired(entry)) {
      this.cache.delete(key);
      return undefined;
    }

    entry.lastAccessedAt = Date.now();
    entry.accessCount++;

    return entry.value;
  }

  set(key: string, value: T): void {
    this.evictIfNeeded();

    const now = Date.now();
    this.cache.set(key, {
      value,
      createdAt: now,
      lastAccessedAt: now,
      accessCount: 0,
    });
  }

  has(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) {
      return false;
    }
    if (this.isExpired(entry)) {
      this.cache.delete(key);
      return false;
    }
    return true;
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  keys(): string[] {
    return Array.from(this.cache.keys());
  }

  private isExpired(entry: CacheEntry<T>): boolean {
    return Date.now() - entry.createdAt > this.ttlMs;
  }

  private evictIfNeeded(): void {
    while (this.cache.size >= this.maxSize) {
      this.evictOne();
    }
  }

  private evictOne(): void {
    if (this.cache.size === 0) {
      return;
    }

    let keyToEvict: string | undefined;

    if (this.evictStrategy === 'lru') {
      let oldestAccessTime = Infinity;
      for (const [key, entry] of this.cache.entries()) {
        if (entry.lastAccessedAt < oldestAccessTime) {
          oldestAccessTime = entry.lastAccessedAt;
          keyToEvict = key;
        }
      }
    } else {
      let oldestCreatedTime = Infinity;
      for (const [key, entry] of this.cache.entries()) {
        if (entry.createdAt < oldestCreatedTime) {
          oldestCreatedTime = entry.createdAt;
          keyToEvict = key;
        }
      }
    }

    if (keyToEvict) {
      this.cache.delete(keyToEvict);
    }
  }

  getStats(): {
    size: number;
    maxSize: number;
    ttlMs: number;
    keys: string[];
  } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      ttlMs: this.ttlMs,
      keys: this.keys(),
    };
  }
}
