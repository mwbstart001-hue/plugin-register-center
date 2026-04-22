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
    pluginName: string,
    currentState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      currentState,
      metadata,
      changedFields: ['name', 'enabled', 'priority'],
    };

    return this.emit(pluginName, PluginEventType.CREATED, details);
  }

  emitPluginUpdated(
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

    return this.emit(pluginName, PluginEventType.UPDATED, details);
  }

  emitPluginDeleted(
    pluginName: string,
    previousState: PluginState,
    metadata?: Record<string, any>,
  ): number {
    const details: PluginEventDetails = {
      previousState,
      metadata,
    };

    return this.emit(pluginName, PluginEventType.DELETED, details);
  }

  emitPluginEnabled(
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

    return this.emit(pluginName, PluginEventType.ENABLED, details);
  }

  emitPluginDisabled(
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

    return this.emit(pluginName, PluginEventType.DISABLED, details);
  }

  emitPluginPublished(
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

    return this.emit(pluginName, PluginEventType.PUBLISHED, details);
  }

  emitPluginUnpublished(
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

    return this.emit(pluginName, PluginEventType.UNPUBLISHED, details);
  }

  emitPluginVersionChanged(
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

    return this.emit(pluginName, PluginEventType.VERSION_CHANGED, details);
  }

  emitCustomEvent(
    pluginName: string,
    eventType: PluginEventType,
    details: PluginEventDetails,
  ): number {
    return this.emit(pluginName, eventType, details);
  }

  private emit(
    pluginName: string,
    eventType: PluginEventType,
    details: PluginEventDetails,
  ): number {
    const message = createPluginNotification(pluginName, eventType, details);

    this.logger.log(
      `Emitting ${eventType} event for plugin ${pluginName}`,
    );

    const subscriberIds = this.subscriptionManager.getPluginSubscribers(pluginName);

    if (subscriberIds.length === 0) {
      this.logger.debug(`No subscribers for plugin ${pluginName}`);
      return 0;
    }

    const subscriberCount = this.broadcaster.broadcastToPluginSubscribers(
      pluginName,
      message,
      subscriberIds,
    );

    this.logger.debug(
      `Event ${eventType} for plugin ${pluginName} sent to ${subscriberCount} subscribers`,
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
