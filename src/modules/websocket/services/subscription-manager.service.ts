import { Injectable, Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { ConnectionInfo } from '../types/websocket.types';

@Injectable()
export class SubscriptionManagerService {
  private readonly logger = new Logger(SubscriptionManagerService.name);

  private readonly clientSubscriptions: Map<string, Set<string>> = new Map();
  private readonly pluginSubscribers: Map<string, Set<string>> = new Map();
  private readonly clientInfo: Map<string, ConnectionInfo> = new Map();

  subscribe(clientId: string, pluginName: string): boolean {
    if (!this.clientSubscriptions.has(clientId)) {
      this.clientSubscriptions.set(clientId, new Set());
    }

    const clientSubs = this.clientSubscriptions.get(clientId)!;
    if (clientSubs.has(pluginName)) {
      this.logger.debug(`Client ${clientId} is already subscribed to plugin ${pluginName}`);
      return false;
    }

    clientSubs.add(pluginName);

    if (!this.pluginSubscribers.has(pluginName)) {
      this.pluginSubscribers.set(pluginName, new Set());
    }

    this.pluginSubscribers.get(pluginName)!.add(clientId);

    this.updateClientSubscriptionsInfo(clientId);

    this.logger.debug(`Client ${clientId} subscribed to plugin ${pluginName}`);
    return true;
  }

  subscribeMultiple(clientId: string, pluginNames: string[]): Map<string, boolean> {
    const results = new Map<string, boolean>();

    for (const pluginName of pluginNames) {
      results.set(pluginName, this.subscribe(clientId, pluginName));
    }

    return results;
  }

  unsubscribe(clientId: string, pluginName: string): boolean {
    const clientSubs = this.clientSubscriptions.get(clientId);
    if (!clientSubs || !clientSubs.has(pluginName)) {
      this.logger.debug(`Client ${clientId} is not subscribed to plugin ${pluginName}`);
      return false;
    }

    clientSubs.delete(pluginName);

    const pluginSubs = this.pluginSubscribers.get(pluginName);
    if (pluginSubs) {
      pluginSubs.delete(clientId);
      if (pluginSubs.size === 0) {
        this.pluginSubscribers.delete(pluginName);
      }
    }

    if (clientSubs.size === 0) {
      this.clientSubscriptions.delete(clientId);
    }

    this.updateClientSubscriptionsInfo(clientId);

    this.logger.debug(`Client ${clientId} unsubscribed from plugin ${pluginName}`);
    return true;
  }

  unsubscribeMultiple(clientId: string, pluginNames: string[]): Map<string, boolean> {
    const results = new Map<string, boolean>();

    for (const pluginName of pluginNames) {
      results.set(pluginName, this.unsubscribe(clientId, pluginName));
    }

    return results;
  }

  getClientSubscriptions(clientId: string): string[] {
    const subscriptions = this.clientSubscriptions.get(clientId);
    return subscriptions ? Array.from(subscriptions) : [];
  }

  getPluginSubscribers(pluginName: string): string[] {
    const subscribers = this.pluginSubscribers.get(pluginName);
    return subscribers ? Array.from(subscribers) : [];
  }

  isSubscribed(clientId: string, pluginName: string): boolean {
    const subscriptions = this.clientSubscriptions.get(clientId);
    return subscriptions?.has(pluginName) ?? false;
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

    for (const pluginName of subscriptions) {
      const pluginSubs = this.pluginSubscribers.get(pluginName);
      if (pluginSubs) {
        pluginSubs.delete(clientId);
        if (pluginSubs.size === 0) {
          this.pluginSubscribers.delete(pluginName);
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
