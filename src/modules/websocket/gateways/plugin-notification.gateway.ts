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
import { WebSocketBroadcasterService } from '../services/websocket-broadcaster.service';
import { ConnectionThrottleService } from '../services/connection-throttle.service';
import { WebSocketAuthMiddleware } from '../middleware/websocket-auth.middleware';
import { PluginIdentifierResolverService } from '../services/plugin-identifier-resolver.service';
import {
  WebSocketEvent,
  WebSocketMessage,
  SubscribePayload,
  UnsubscribePayload,
  SubscribeResult,
  UnsubscribeResult,
  createErrorMessage,
  WebSocketErrorCodes,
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

  constructor(
    private readonly subscriptionManager: SubscriptionManagerService,
    private readonly broadcaster: WebSocketBroadcasterService,
    private readonly throttleService: ConnectionThrottleService,
    private readonly authMiddleware: WebSocketAuthMiddleware,
    private readonly identifierResolver: PluginIdentifierResolverService,
  ) {}

  afterInit(server: Server): void {
    this.broadcaster.setServer(server);
    server.use((socket, next) => this.authMiddleware.use(socket, next));
    this.logger.log('Plugin Notification WebSocket Gateway initialized with JWT authentication');
  }

  handleConnection(client: Socket): void {
    const user = (client as any).user;
    const userId = user?.id;
    const ip = this.getClientIp(client);

    const throttleResult = this.throttleService.canConnect(userId, ip);

    if (!throttleResult.allowed) {
      this.logger.warn(
        `Connection rejected for client ${client.id}: ${throttleResult.reason}`,
      );

      client.emit(WebSocketEvent.ERROR, {
        event: WebSocketEvent.ERROR,
        timestamp: new Date().toISOString(),
        data: {
          code: WebSocketErrorCodes.INTERNAL_ERROR,
          message: throttleResult.reason,
          details: {
            retryAfter: throttleResult.retryAfter,
          },
        },
      } as WebSocketMessage);

      client.disconnect();
      return;
    }

    this.throttleService.registerConnection(client.id, userId, ip);
    this.subscriptionManager.registerClient(client);

    if (user) {
      this.logger.log(
        `Authenticated client connected: ${client.id}, userId: ${user.id}, username: ${user.username}, ip: ${ip}`,
      );
    } else {
      this.logger.log(
        `Anonymous client connected: ${client.id}, ip: ${ip}`,
      );
    }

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
    const user = (client as any).user;
    const userId = user?.id;
    const ip = this.getClientIp(client);

    this.throttleService.unregisterConnection(client.id, userId, ip);
    const clearedSubscriptions = this.subscriptionManager.unregisterClient(client.id);

    this.logger.log(
      `Client disconnected: ${client.id}, cleared ${clearedSubscriptions.length} subscriptions`,
    );
  }

  @SubscribeMessage(WebSocketEvent.SUBSCRIBE)
  async handleSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SubscribePayload,
  ): Promise<WebSocketMessage<SubscribeResult[] | WebSocketError>> {
    const { pluginNames } = payload;

    if (!pluginNames || !Array.isArray(pluginNames) || pluginNames.length === 0) {
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        'pluginNames must be a non-empty array',
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    for (const identifier of pluginNames) {
      if (typeof identifier !== 'string') {
        const errorMsg = createErrorMessage(
          WebSocketErrorCodes.INVALID_PAYLOAD,
          'Plugin identifier must be a string',
        );
        client.emit(WebSocketEvent.ERROR, errorMsg);
        return errorMsg;
      }

      const trimmed = identifier.trim();

      if (trimmed === '') {
        const errorMsg = createErrorMessage(
          WebSocketErrorCodes.INVALID_PAYLOAD,
          'Plugin identifier cannot be empty or whitespace only',
        );
        client.emit(WebSocketEvent.ERROR, errorMsg);
        return errorMsg;
      }
    }

    const { resolved, invalid, allValid } = await this.identifierResolver.resolveAll(pluginNames);

    if (!allValid) {
      const invalidIdentifiers = invalid.map(i => `'${i.identifier}'`).join(', ');
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        `Invalid plugin identifier(s): ${invalidIdentifiers}. Must be a valid UUID or existing plugin name.`,
        { invalidIdentifiers: invalid.map(i => i.identifier) },
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    const results: SubscribeResult[] = [];

    for (const resolvedItem of resolved) {
      const wasAdded = this.subscriptionManager.subscribe(client.id, resolvedItem.pluginId);
      results.push({
        success: true,
        pluginId: resolvedItem.pluginId,
        identifierType: resolvedItem.identifierType,
        identifier: resolvedItem.identifier,
        message: wasAdded ? 'Subscribed successfully' : 'Already subscribed',
      });
    }

    const response: WebSocketMessage<SubscribeResult[]> = {
      event: WebSocketEvent.SUBSCRIBED,
      timestamp: new Date().toISOString(),
      data: results,
    };

    client.emit(WebSocketEvent.SUBSCRIBED, response);

    this.logger.log(
      `Client ${client.id} subscribed to ${resolved.length} plugin(s)`,
    );

    return response;
  }

  @SubscribeMessage(WebSocketEvent.UNSUBSCRIBE)
  async handleUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: UnsubscribePayload,
  ): Promise<WebSocketMessage<UnsubscribeResult[] | WebSocketError>> {
    const { pluginNames } = payload;

    if (!pluginNames || !Array.isArray(pluginNames) || pluginNames.length === 0) {
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        'pluginNames must be a non-empty array',
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    for (const identifier of pluginNames) {
      if (typeof identifier !== 'string') {
        const errorMsg = createErrorMessage(
          WebSocketErrorCodes.INVALID_PAYLOAD,
          'Plugin identifier must be a string',
        );
        client.emit(WebSocketEvent.ERROR, errorMsg);
        return errorMsg;
      }

      const trimmed = identifier.trim();

      if (trimmed === '') {
        const errorMsg = createErrorMessage(
          WebSocketErrorCodes.INVALID_PAYLOAD,
          'Plugin identifier cannot be empty or whitespace only',
        );
        client.emit(WebSocketEvent.ERROR, errorMsg);
        return errorMsg;
      }
    }

    const { resolved, invalid, allValid } = await this.identifierResolver.resolveAll(pluginNames);

    if (!allValid) {
      const invalidIdentifiers = invalid.map(i => `'${i.identifier}'`).join(', ');
      const errorMsg = createErrorMessage(
        WebSocketErrorCodes.INVALID_PAYLOAD,
        `Invalid plugin identifier(s): ${invalidIdentifiers}. Must be a valid UUID or existing plugin name.`,
        { invalidIdentifiers: invalid.map(i => i.identifier) },
      );
      client.emit(WebSocketEvent.ERROR, errorMsg);
      return errorMsg;
    }

    const results: UnsubscribeResult[] = [];

    for (const resolvedItem of resolved) {
      const wasRemoved = this.subscriptionManager.unsubscribe(client.id, resolvedItem.pluginId);
      results.push({
        success: wasRemoved,
        pluginId: resolvedItem.pluginId,
        identifierType: resolvedItem.identifierType,
        identifier: resolvedItem.identifier,
        message: wasRemoved ? 'Unsubscribed successfully' : 'Not subscribed',
      });
    }

    const response: WebSocketMessage<UnsubscribeResult[]> = {
      event: WebSocketEvent.UNSUBSCRIBED,
      timestamp: new Date().toISOString(),
      data: results,
    };

    client.emit(WebSocketEvent.UNSUBSCRIBED, response);

    this.logger.log(
      `Client ${client.id} unsubscribed from ${resolved.length} plugin(s)`,
    );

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

  getConnectionStats(): {
    connectedClients: number;
    totalSubscriptions: number;
    activePlugins: number;
  } {
    return this.subscriptionManager.getStats();
  }

  private getClientIp(client: Socket): string {
    const forwarded = client.handshake.headers['x-forwarded-for'] as string;
    if (forwarded) {
      const ip = forwarded.split(',')[0].trim();
      if (ip) return ip;
    }

    const realIp = client.handshake.headers['x-real-ip'] as string;
    if (realIp) return realIp;

    return client.handshake.address || 'unknown';
  }
}
