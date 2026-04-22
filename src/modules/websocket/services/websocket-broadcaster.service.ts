import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Server } from 'socket.io';
import { WebSocketMessage, PluginEventData, WebSocketEvent } from '../types/websocket.types';

@Injectable()
export class WebSocketBroadcasterService {
  private readonly logger = new Logger(WebSocketBroadcasterService.name);
  private server: Server | null = null;

  setServer(server: Server): void {
    this.server = server;
    this.logger.log('WebSocket server registered with broadcaster');
  }

  getServer(): Server | null {
    return this.server;
  }

  isServerReady(): boolean {
    return this.server !== null;
  }

  broadcastToPluginSubscribers(
    pluginName: string,
    event: WebSocketMessage<PluginEventData>,
    subscriberClientIds: string[],
  ): number {
    if (!this.server || subscriberClientIds.length === 0) {
      this.logger.debug(
        `Server not ready or no subscribers for plugin ${pluginName}, skipping broadcast`,
      );
      return 0;
    }

    let actualCount = 0;

    for (const clientId of subscriberClientIds) {
      const client = this.server.sockets.sockets.get(clientId);
      if (client) {
        client.emit(WebSocketEvent.PLUGIN_NOTIFICATION, event);
        actualCount++;
      }
    }

    this.logger.debug(
      `Broadcasted event to ${actualCount}/${subscriberClientIds.length} subscribers for plugin ${pluginName}`,
    );

    return actualCount;
  }

  broadcastToClient(
    clientId: string,
    eventName: string,
    data: any,
  ): boolean {
    if (!this.server) {
      return false;
    }

    const client = this.server.sockets.sockets.get(clientId);
    if (!client) {
      return false;
    }

    client.emit(eventName, data);
    return true;
  }

  getConnectedClientCount(): number {
    if (!this.server) {
      return 0;
    }
    return this.server.sockets.sockets.size;
  }

  getClientById(clientId: string) {
    if (!this.server) {
      return null;
    }
    return this.server.sockets.sockets.get(clientId) || null;
  }
}
