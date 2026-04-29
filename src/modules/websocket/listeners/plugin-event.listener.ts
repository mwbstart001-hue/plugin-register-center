import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WebSocketBroadcasterService } from '../services/websocket-broadcaster.service';
import { SubscriptionManagerService } from '../services/subscription-manager.service';
import {
  PluginEventType,
  PluginEventData,
  createPluginNotification,
} from '../types/websocket.types';

@Injectable()
export class PluginEventListener {
  private readonly logger = new Logger(PluginEventListener.name);

  constructor(
    private readonly broadcaster: WebSocketBroadcasterService,
    private readonly subscriptionManager: SubscriptionManagerService,
  ) {}

  @OnEvent('plugin:*')
  handlePluginEvent(eventData: PluginEventData): void {
    this.logger.log(
      `Received event: ${eventData.eventType} for plugin ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );

    const subscriberIds = this.subscriptionManager.getPluginSubscribers(eventData.pluginId);

    if (subscriberIds.length === 0) {
      this.logger.debug(
        `No subscribers for plugin ${eventData.pluginName} (id: ${eventData.pluginId})`,
      );
      return;
    }

    const message = createPluginNotification(
      eventData.pluginId,
      eventData.pluginName,
      eventData.eventType,
      eventData.details,
    );

    const subscriberCount = this.broadcaster.broadcastToPluginSubscribers(
      eventData.pluginId,
      message,
      subscriberIds,
    );

    this.logger.debug(
      `Event ${eventData.eventType} for plugin ${eventData.pluginName} (id: ${eventData.pluginId}) sent to ${subscriberCount} subscribers`,
    );
  }

  @OnEvent('plugin:created')
  handlePluginCreated(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin created: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:updated')
  handlePluginUpdated(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin updated: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:deleted')
  handlePluginDeleted(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin deleted: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:enabled')
  handlePluginEnabled(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin enabled: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:disabled')
  handlePluginDisabled(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin disabled: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:published')
  handlePluginPublished(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin published: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:unpublished')
  handlePluginUnpublished(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin unpublished: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }

  @OnEvent('plugin:version_changed')
  handlePluginVersionChanged(eventData: PluginEventData): void {
    this.logger.verbose(
      `Plugin version changed: ${eventData.pluginName} (id: ${eventData.pluginId})`,
    );
  }
}
