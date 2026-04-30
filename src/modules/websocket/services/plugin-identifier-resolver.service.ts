import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Plugin } from '../../../core/entities';
import {
  isValidUUID,
  SubscriptionIdentifierType,
  PluginEventData,
} from '../types/websocket.types';
import { TTLCache } from './ttl-cache.service';

export interface ResolvedIdentifier {
  identifier: string;
  identifierType: SubscriptionIdentifierType;
  pluginId: string;
  pluginName: string;
  isValid: boolean;
}

interface PluginCacheEntry {
  pluginId: string;
  pluginName: string;
  isValid: boolean;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_SIZE = 1000;

@Injectable()
export class PluginIdentifierResolverService implements OnModuleInit {
  private readonly logger = new Logger(PluginIdentifierResolverService.name);

  private readonly nameToIdCache: TTLCache<PluginCacheEntry>;
  private readonly idToNameCache: TTLCache<PluginCacheEntry>;

  constructor(
    @InjectRepository(Plugin)
    private readonly pluginRepository: Repository<Plugin>,
  ) {
    this.nameToIdCache = new TTLCache<PluginCacheEntry>({
      ttlMs: CACHE_TTL_MS,
      maxSize: CACHE_MAX_SIZE,
      evictStrategy: 'lru',
    });

    this.idToNameCache = new TTLCache<PluginCacheEntry>({
      ttlMs: CACHE_TTL_MS,
      maxSize: CACHE_MAX_SIZE,
      evictStrategy: 'lru',
    });
  }

  onModuleInit(): void {
    this.logger.log(
      `PluginIdentifierResolverService initialized with cache TTL: ${CACHE_TTL_MS}ms, max size: ${CACHE_MAX_SIZE}`,
    );
  }

  resolveIdentifier(identifier: string): {
    type: SubscriptionIdentifierType;
    isUUID: boolean;
  } {
    const trimmed = identifier.trim();
    const isUUID = isValidUUID(trimmed);

    return {
      type: isUUID
        ? SubscriptionIdentifierType.UUID
        : SubscriptionIdentifierType.NAME,
      isUUID,
    };
  }

  async resolve(identifier: string): Promise<ResolvedIdentifier> {
    const trimmed = identifier.trim();
    const { type, isUUID } = this.resolveIdentifier(trimmed);

    if (isUUID) {
      const cached = this.idToNameCache.get(trimmed);
      if (cached) {
        return {
          identifier: trimmed,
          identifierType: SubscriptionIdentifierType.UUID,
          pluginId: cached.pluginId,
          pluginName: cached.pluginName,
          isValid: cached.isValid,
        };
      }

      const plugin = await this.pluginRepository.findOne({
        where: { id: trimmed, isDeleted: false },
      });

      if (plugin) {
        const entry: PluginCacheEntry = {
          pluginId: plugin.id,
          pluginName: plugin.name,
          isValid: true,
        };
        this.idToNameCache.set(trimmed, entry);
        this.nameToIdCache.set(plugin.name, entry);

        return {
          identifier: trimmed,
          identifierType: SubscriptionIdentifierType.UUID,
          pluginId: plugin.id,
          pluginName: plugin.name,
          isValid: true,
        };
      }

      const invalidEntry: PluginCacheEntry = {
        pluginId: trimmed,
        pluginName: '',
        isValid: false,
      };
      this.idToNameCache.set(trimmed, invalidEntry);

      return {
        identifier: trimmed,
        identifierType: SubscriptionIdentifierType.UUID,
        pluginId: trimmed,
        pluginName: '',
        isValid: false,
      };
    }

    const cached = this.nameToIdCache.get(trimmed);
    if (cached) {
      return {
        identifier: trimmed,
        identifierType: SubscriptionIdentifierType.NAME,
        pluginId: cached.pluginId,
        pluginName: cached.pluginName,
        isValid: cached.isValid,
      };
    }

    const plugin = await this.pluginRepository.findOne({
      where: { name: trimmed, isDeleted: false },
    });

    if (plugin) {
      const entry: PluginCacheEntry = {
        pluginId: plugin.id,
        pluginName: plugin.name,
        isValid: true,
      };
      this.nameToIdCache.set(trimmed, entry);
      this.idToNameCache.set(plugin.id, entry);

      return {
        identifier: trimmed,
        identifierType: SubscriptionIdentifierType.NAME,
        pluginId: plugin.id,
        pluginName: plugin.name,
        isValid: true,
      };
    }

    const invalidEntry: PluginCacheEntry = {
      pluginId: '',
      pluginName: trimmed,
      isValid: false,
    };
    this.nameToIdCache.set(trimmed, invalidEntry);

    return {
      identifier: trimmed,
      identifierType: SubscriptionIdentifierType.NAME,
      pluginId: '',
      pluginName: trimmed,
      isValid: false,
    };
  }

  async resolveAll(identifiers: string[]): Promise<{
    resolved: ResolvedIdentifier[];
    invalid: ResolvedIdentifier[];
    allValid: boolean;
  }> {
    const resolvedList: ResolvedIdentifier[] = [];
    const invalidList: ResolvedIdentifier[] = [];

    for (const identifier of identifiers) {
      const resolved = await this.resolve(identifier);
      if (resolved.isValid) {
        resolvedList.push(resolved);
      } else {
        invalidList.push(resolved);
      }
    }

    return {
      resolved: resolvedList,
      invalid: invalidList,
      allValid: invalidList.length === 0,
    };
  }

  async pluginNameToId(pluginName: string): Promise<string | null> {
    const trimmed = pluginName.trim();
    const resolved = await this.resolve(trimmed);
    if (resolved.isValid) {
      return resolved.pluginId;
    }
    return null;
  }

  async pluginIdToName(pluginId: string): Promise<string | null> {
    const trimmed = pluginId.trim();
    if (!isValidUUID(trimmed)) {
      return null;
    }
    const resolved = await this.resolve(trimmed);
    if (resolved.isValid) {
      return resolved.pluginName;
    }
    return null;
  }

  @OnEvent('plugin:created')
  handlePluginCreated(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin created: ${eventData.pluginName} (id: ${eventData.pluginId}), adding to cache`,
    );

    const entry: PluginCacheEntry = {
      pluginId: eventData.pluginId,
      pluginName: eventData.pluginName,
      isValid: true,
    };

    this.idToNameCache.set(eventData.pluginId, entry);
    this.nameToIdCache.set(eventData.pluginName, entry);
  }

  @OnEvent('plugin:updated')
  handlePluginUpdated(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin updated: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:deleted')
  handlePluginDeleted(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin deleted: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:enabled')
  handlePluginEnabled(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin enabled: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:disabled')
  handlePluginDisabled(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin disabled: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:published')
  handlePluginPublished(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin published: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:unpublished')
  handlePluginUnpublished(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin unpublished: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  @OnEvent('plugin:version_changed')
  handlePluginVersionChanged(eventData: PluginEventData): void {
    this.logger.debug(
      `Plugin version changed: ${eventData.pluginName} (id: ${eventData.pluginId}), clearing cache`,
    );
    this.invalidateCache(eventData.pluginId, eventData.pluginName);
  }

  invalidateCache(pluginId?: string, pluginName?: string): void {
    if (pluginId) {
      this.idToNameCache.delete(pluginId);
    }
    if (pluginName) {
      this.nameToIdCache.delete(pluginName);
    }

    this.logger.debug(
      `Cache invalidated for plugin: id=${pluginId || 'N/A'}, name=${pluginName || 'N/A'}`,
    );
  }

  clearAllCache(): void {
    this.idToNameCache.clear();
    this.nameToIdCache.clear();
    this.logger.log('All cache cleared');
  }

  getCacheStats(): {
    idCacheSize: number;
    nameCacheSize: number;
    ttlMs: number;
    maxSize: number;
  } {
    return {
      idCacheSize: this.idToNameCache.size(),
      nameCacheSize: this.nameToIdCache.size(),
      ttlMs: CACHE_TTL_MS,
      maxSize: CACHE_MAX_SIZE,
    };
  }
}
