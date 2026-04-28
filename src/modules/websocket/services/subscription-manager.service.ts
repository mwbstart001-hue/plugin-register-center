import { Injectable, Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { ConnectionInfo } from '../types/websocket.types';

@Injectable()
export class SubscriptionManagerService {
  private readonly logger = new Logger(SubscriptionManagerService.name);

  private readonly clientSubscriptions: Map<string, Set<string>> = new Map();
  private readonly pluginSubscribers: Map<string, Set<string>> = new Map();
  private readonly clientInfo: Map<string, ConnectionInfo> = new Map();

  subscribe(clientId: string, pluginId: string): boolean {
    if (!this.clientSubscriptions.has(clientId)) {
      this.clientSubscriptions.set(clientId, new Set());
    }

    const clientSubs = this.clientSubscriptions.get(clientId)!;
    if (clientSubs.has(pluginId)) {
      this.logger.debug(`Client ${clientId} is already subscribed to plugin ${pluginId}`);
      return false;
    }

    clientSubs.add(pluginId);

    if (!this.pluginSubscribers.has(pluginId)) {
      this.pluginSubscribers.set(pluginId, new Set());
    }

    this.pluginSubscribers.get(pluginId)!.add(clientId);

    this.updateClientSubscriptionsInfo(clientId);

    this.logger.debug(`Client ${clientId} subscribed to plugin ${pluginId}`);
    return true;
  }

  subscribeMultiple(clientId: string, pluginIds: string[]): Map<string, boolean> {
    const results = new Map<string, boolean>();

    for (const pluginId of pluginIds) {
      results.set(pluginId, this.subscribe(clientId, pluginId));
    }

    return results;
  }

  unsubscribe(clientId: string, pluginId: string): boolean {
    const clientSubs = this.clientSubscriptions.get(clientId);
    if (!clientSubs || !clientSubs.has(pluginId)) {
      this.logger.debug(`Client ${clientId} is not subscribed to plugin ${pluginId}`);
      return false;
    }

    clientSubs.delete(pluginId);

    const pluginSubs = this.pluginSubscribers.get(pluginId);
    if (pluginSubs) {
      pluginSubs.delete(clientId);
      if (pluginSubs.size === 0) {
        this.pluginSubscribers.delete(pluginId);
      }
    }

    if (clientSubs.size === 0) {
      this.clientSubscriptions.delete(clientId);
    }

    this.updateClientSubscriptionsInfo(clientId);

    this.logger.debug(`Client ${clientId} unsubscribed from plugin ${pluginId}`);
    return true;
  }

  unsubscribeMultiple(clientId: string, pluginIds: string[]): Map<string, boolean> {
    const results = new Map<string, boolean>();

    for (const pluginId of pluginIds) {
      results.set(pluginId, this.unsubscribe(clientId, pluginId));
    }

    return results;
  }

  getClientSubscriptions(clientId: string): string[] {
    const subscriptions = this.clientSubscriptions.get(clientId);
    return subscriptions ? Array.from(subscriptions) : [];
  }

  getPluginSubscribers(pluginId: string): string[] {
    const subscribers = this.pluginSubscribers.get(pluginId);
    return subscribers ? Array.from(subscribers) : [];
  }

  isSubscribed(clientId: string, pluginId: string): boolean {
    const subscriptions = this.clientSubscriptions.get(clientId);
    return subscriptions?.has(pluginId) ?? false;
  }

  registerClient(client: Socket): void {
    const clientId = client.id;
    const user = (client as any).user;

    const info: ConnectionInfo = {
      clientId,
      userId: user?.id,
      username: user?.username,
      connectedAt: new Date(),
      subscriptions: [],
    };

    this.clientInfo.set(clientId, info);
    this.clientSubscriptions.set(clientId, new Set());

    this.logger.log(`Client registered: ${clientId} (user: ${user?.username || 'unknown'})`);
  }

  unregisterClient(clientId: string): string[] {
    const subscriptions = this.getClientSubscriptions(clientId);

    for (const pluginId of subscriptions) {
      const pluginSubs = this.pluginSubscribers.get(pluginId);
      if (pluginSubs) {
        pluginSubs.delete(clientId);
        if (pluginSubs.size === 0) {
          this.pluginSubscribers.delete(pluginId);
        }
      }
    }

    this.clientSubscriptions.delete(clientId);
    this.clientInfo.delete(clientId);

    this.logger.log(`Client unregistered: ${clientId}, cleared ${subscriptions.length} subscriptions`);
    return subscriptions;
  }

  getClientInfo(clientId: string): ConnectionInfo | undefined {
    return this.clientInfo.get(clientId);
  }

  getConnectedClients(): number {
    return this.clientInfo.size;
  }

  getTotalSubscriptions(): number {
    let total = 0;
    for (const subs of this.clientSubscriptions.values()) {
      total += subs.size;
    }
    return total;
  }

  getActivePlugins(): number {
    return this.pluginSubscribers.size;
  }

  private updateClientSubscriptionsInfo(clientId: string): void {
    const info = this.clientInfo.get(clientId);
    if (info) {
      info.subscriptions = this.getClientSubscriptions(clientId);
    }
  }

  getStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    return {
      connectedClients: this.getConnectedClients(),
      totalSubscriptions: this.getTotalSubscriptions(),
      activePlugins: this.getActivePlugins(),
    };
  }
}
