import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plugin } from '../../../core/entities';
import {
  isValidUUID,
  SubscriptionIdentifierType,
} from '../types/websocket.types';

export interface ResolvedIdentifier {
  identifier: string;
  identifierType: SubscriptionIdentifierType;
  pluginId: string;
  pluginName: string;
  isValid: boolean;
}

@Injectable()
export class PluginIdentifierResolverService {
  private readonly logger = new Logger(PluginIdentifierResolverService.name);

  constructor(
    @InjectRepository(Plugin)
    private readonly pluginRepository: Repository<Plugin>,
  ) {}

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
      const plugin = await this.pluginRepository.findOne({
        where: { id: trimmed, isDeleted: false },
      });

      if (plugin) {
        return {
          identifier: trimmed,
          identifierType: SubscriptionIdentifierType.UUID,
          pluginId: plugin.id,
          pluginName: plugin.name,
          isValid: true,
        };
      }

      return {
        identifier: trimmed,
        identifierType: SubscriptionIdentifierType.UUID,
        pluginId: trimmed,
        pluginName: '',
        isValid: false,
      };
    }

    const plugin = await this.pluginRepository.findOne({
      where: { name: trimmed, isDeleted: false },
    });

    if (plugin) {
      return {
        identifier: trimmed,
        identifierType: SubscriptionIdentifierType.NAME,
        pluginId: plugin.id,
        pluginName: plugin.name,
        isValid: true,
      };
    }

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
    const plugin = await this.pluginRepository.findOne({
      where: { name: trimmed, isDeleted: false },
    });

    if (plugin) {
      return plugin.id;
    }

    return null;
  }

  async pluginIdToName(pluginId: string): Promise<string | null> {
    const trimmed = pluginId.trim();
    if (!isValidUUID(trimmed)) {
      return null;
    }

    const plugin = await this.pluginRepository.findOne({
      where: { id: trimmed, isDeleted: false },
    });

    if (plugin) {
      return plugin.name;
    }

    return null;
  }
}
