import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { SubscriptionManagerService } from '../services/subscription-manager.service';
import {
  WebSocketEvent,
  WebSocketMessage,
  SubscribePayload,
  UnsubscribePayload,
  SubscribeResult,
  UnsubscribeResult,
  createErrorMessage,
  WebSocketErrorCodes,
  PluginEventData,
  WebSocketError,
} from '../types/websocket.types';

@WebSocketGateway({
  namespace: '/plugin-notifications',
  cors: {
    origin: '*',
  },
  transports: ['websocket', 'polling'],
})
export class PluginNotificationGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(PluginNotificationGateway.name);

  constructor(private readonly subscriptionManager: SubscriptionManagerService) {}

  afterInit(server: Server): void {
    this.logger.log('Plugin Notification WebSocket Gateway initialized');
  }

  handleConnection(client: Socket): void {
    const user = (client as any).user;
    this.subscriptionManager.registerClient(client);

    this.logger.log(
      `Client connected: ${client.id}, user: ${user?.username || 'anonymous'}`,
    );

    client.emit(WebSocketEvent.AUTHENTICATED, {
      event: WebSocketEvent.AUTHENTICATED,
      timestamp: new Date().toISOString(),
      data: {
        clientId: client.id,
        userId: user?.id,
        username: user?.username,
      },
    } as WebSocketMessage);
  }

  handleDisconnect(client: Socket): void {
    const clearedSubscriptions = this.subscriptionManager.unregisterClient(client.id);

    this.logger.log(
      `Client disconnected: ${client.id}, cleared ${clearedSubscriptions.length} subscriptions`,
    );
  }

  @SubscribeMessage(WebSocketEvent.SUBSCRIBE)
  handleSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SubscribePayload,
  ): WebSocketMessage<SubscribeResult[] | WebSocketError> {
    const { pluginNames } = payload;

    if (!pluginNames || !Array.isArray(pluginNames) || pluginNames.length === 0) {
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        'pluginNames must be a non-empty array',
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    const results: SubscribeResult[] = [];

    for (const pluginName of pluginNames) {
      if (!pluginName || typeof pluginName !== 'string' || pluginName.trim() === '') {
        results.push({
          success: false,
          pluginName: pluginName || 'unknown',
          message: 'Invalid plugin name',
        });
        continue;
      }

      const wasAdded = this.subscriptionManager.subscribe(client.id, pluginName.trim());
      results.push({
        success: wasAdded,
        pluginName: pluginName.trim(),
        message: wasAdded ? 'Subscribed successfully' : 'Already subscribed',
      });
    }

    const response: WebSocketMessage<SubscribeResult[]> = {
      event: WebSocketEvent.SUBSCRIBED,
      timestamp: new Date().toISOString(),
      data: results,
    };

    client.emit(WebSocketEvent.SUBSCRIBED, response);

    return response;
  }

  @SubscribeMessage(WebSocketEvent.UNSUBSCRIBE)
  handleUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: UnsubscribePayload,
  ): WebSocketMessage<UnsubscribeResult[] | WebSocketError> {
    const { pluginNames } = payload;

    if (!pluginNames || !Array.isArray(pluginNames) || pluginNames.length === 0) {
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        'pluginNames must be a non-empty array',
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    const results: UnsubscribeResult[] = [];

    for (const pluginName of pluginNames) {
      if (!pluginName || typeof pluginName !== 'string' || pluginName.trim() === '') {
        results.push({
          success: false,
          pluginName: pluginName || 'unknown',
          message: 'Invalid plugin name',
        });
        continue;
      }

      const wasRemoved = this.subscriptionManager.unsubscribe(client.id, pluginName.trim());
      results.push({
        success: wasRemoved,
        pluginName: pluginName.trim(),
        message: wasRemoved ? 'Unsubscribed successfully' : 'Not subscribed',
      });
    }

    const response: WebSocketMessage<UnsubscribeResult[]> = {
      event: WebSocketEvent.UNSUBSCRIBED,
      timestamp: new Date().toISOString(),
      data: results,
    };

    client.emit(WebSocketEvent.UNSUBSCRIBED, response);

    return response;
  }

  @SubscribeMessage(WebSocketEvent.GET_SUBSCRIPTIONS)
  handleGetSubscriptions(
    @ConnectedSocket() client: Socket,
  ): WebSocketMessage<string[]> {
    const subscriptions = this.subscriptionManager.getClientSubscriptions(client.id);

    return {
      event: WebSocketEvent.SUBSCRIPTIONS_LIST,
      timestamp: new Date().toISOString(),
      data: subscriptions,
    };
  }

  broadcastToPluginSubscribers(
    pluginName: string,
    event: WebSocketMessage<PluginEventData>,
  ): number {
    const subscribers = this.subscriptionManager.getPluginSubscribers(pluginName);

    if (subscribers.length === 0) {
      this.logger.debug(`No subscribers for plugin ${pluginName}, skipping broadcast`);
      return 0;
    }

    for (const clientId of subscribers) {
      const client = this.server.sockets.sockets.get(clientId);
      if (client) {
        client.emit(WebSocketEvent.PLUGIN_NOTIFICATION, event);
      }
    }

    this.logger.debug(
      `Broadcasted event to ${subscribers.length} subscribers for plugin ${pluginName}`,
    );

    return subscribers.length;
  }

  getConnectionStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    return this.subscriptionManager.getStats();
  }
}
