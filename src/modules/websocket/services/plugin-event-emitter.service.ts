import { Injectable, Logger } from '@nestjs/common';
import { WebSocketBroadcasterService } from './websocket-broadcaster.service';
import { SubscriptionManagerService } from './subscription-manager.service';
import {
  PluginEventType,
  PluginEventDetails,
  PluginState,
  createPluginNotification,
  WebSocketMessage,
  PluginEventData,
} from '../types/websocket.types';

@Injectable()
export class PluginEventEmitterService {
  private readonly logger = new Logger(PluginEventEmitterService.name);

  constructor(
    private readonly broadcaster: WebSocketBroadcasterService,
    private readonly subscriptionManager: SubscriptionManagerService,
  ) {}

  emitPluginCreated(
    pluginId: string,
    pluginName: string,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      currentState,
      metadata,
      changedFields: ['name', 'enabled', 'priority'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.CREATED, details);
  }

  emitPluginUpdated(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    currentState: PluginState,
    changedFields: string[],
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      currentState,
      metadata,
      changedFields,
    };

    return this.emit(pluginId, pluginName, PluginEventType.UPDATED, details);
  }

  emitPluginDeleted(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      metadata,
    };

    return this.emit(pluginId, pluginName, PluginEventType.DELETED, details);
  }

  emitPluginEnabled(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      currentState,
      metadata,
      changedFields: ['enabled'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.ENABLED, details);
  }

  emitPluginDisabled(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      currentState,
      metadata,
      changedFields: ['enabled'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.DISABLED, details);
  }

  emitPluginPublished(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      currentState,
      metadata,
      changedFields: ['active'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.PUBLISHED, details);
  }

  emitPluginUnpublished(
    pluginId: string,
    pluginName: string,
    previousState: PluginState,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      currentState,
      metadata,
      changedFields: ['active'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.UNPUBLISHED, details);
  }

  emitPluginVersionChanged(
    pluginId: string,
    pluginName: string,
    newVersion: string,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      currentState,
      metadata: {
        ...metadata,
        newVersion,
      },
      changedFields: ['version', 'latestVersion'],
    };

    return this.emit(pluginId, pluginName, PluginEventType.VERSION_CHANGED, details);
  }

  emitCustomEvent(
    pluginId: string,
    pluginName: string,
    eventType: PluginEventType,
    details: PluginEventDetails,
  ): number {
    return this.emit(pluginId, pluginName, eventType, details);
  }

  private emit(
    pluginId: string,
    pluginName: string,
    eventType: PluginEventType,
    details: PluginEventDetails,
  ): number {
    const message = createPluginNotification(pluginId, pluginName, eventType, details);

    this.logger.log(
      `Emitting ${eventType} event for plugin ${pluginName} (id: ${pluginId})`,
    );

    const subscriberIds = this.subscriptionManager.getPluginSubscribers(pluginId);

    if (subscriberIds.length === 0) {
      this.logger.debug(`No subscribers for plugin ${pluginName} (id: ${pluginId})`);
      return 0;
    }

    const subscriberCount = this.broadcaster.broadcastToPluginSubscribers(
      pluginId,
      message,
      subscriberIds,
    );

    this.logger.debug(
      `Event ${eventType} for plugin ${pluginName} (id: ${pluginId}) sent to ${subscriberCount} subscribers`,
    );

    return subscriberCount;
  }

  getStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    return this.subscriptionManager.getStats();
  }
}
