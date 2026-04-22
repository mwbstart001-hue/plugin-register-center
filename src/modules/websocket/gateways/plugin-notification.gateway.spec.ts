import { Test, TestingModule } from '@nestjs/testing';
import { PluginNotificationGateway } from '../gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from '../services/subscription-manager.service';
import { Server, Socket } from 'socket.io';
import {
  WebSocketEvent,
  WebSocketMessage,
  SubscribePayload,
  UnsubscribePayload,
  SubscribeResult,
  UnsubscribeResult,
  PluginEventData,
  PluginEventType,
  createPluginNotification,
} from '../types/websocket.types';

describe('PluginNotificationGateway', () => {
  let gateway: PluginNotificationGateway;
  let subscriptionManager: SubscriptionManagerService;
  let mockServer: Partial<Server>;
  let mockSocket: Partial<Socket>;

  beforeEach(async () => {
    mockServer = {
      sockets: {
        sockets: new Map(),
      },
    } as any;

    mockSocket = {
      id: 'test-client-id',
      emit: jest.fn(),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginNotificationGateway,
        SubscriptionManagerService,
      ],
    }).compile();

    gateway = module.get<PluginNotificationGateway>(PluginNotificationGateway);
    subscriptionManager = module.get<SubscriptionManagerService>(SubscriptionManagerService);

    gateway.server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('handleConnection', () => {
    it('should register client and emit authenticated event', () => {
      const user = { id: 'user-1', username: 'testuser' };
      (mockSocket as any).user = user;

      gateway.handleConnection(mockSocket as Socket);

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo).toBeDefined();
      expect(clientInfo?.userId).toBe('user-1');
      expect(clientInfo?.username).toBe('testuser');
    });
  });

  describe('handleDisconnect', () => {
    it('should unregister client', () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', 'cms');

      gateway.handleDisconnect(mockSocket as Socket);

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo).toBeUndefined();
    });
  });

  describe('handleSubscribe', () => {
    it('should subscribe to plugins and return results', () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: ['cms', 'member'],
      };

      const result = gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);
      expect(Array.isArray(result.data)).toBe(true);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginName).toBe('cms');
      expect(data[0].success).toBe(true);
      expect(data[1].pluginName).toBe('member');
      expect(data[1].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', 'cms')).toBe(true);
      expect(subscriptionManager.isSubscribed('test-client-id', 'member')).toBe(true);
    });

    it('should return error for invalid payload', () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: any = {
        pluginNames: null,
      };

      const result = gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
    });

    it('should return success=false for empty plugin name', () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: ['cms', '', '   '],
      };

      const result = gateway.handleSubscribe(mockSocket as Socket, payload);
      const data = result.data as SubscribeResult[];

      expect(data[0].success).toBe(true);
      expect(data[1].success).toBe(false);
      expect(data[2].success).toBe(false);
    });
  });

  describe('handleUnsubscribe', () => {
    it('should unsubscribe from plugins and return results', () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', 'cms');
      subscriptionManager.subscribe('test-client-id', 'member');

      const payload: UnsubscribePayload = {
        pluginNames: ['cms'],
      };

      const result = gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.UNSUBSCRIBED);

      const data = result.data as UnsubscribeResult[];
      expect(data[0].pluginName).toBe('cms');
      expect(data[0].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', 'cms')).toBe(false);
      expect(subscriptionManager.isSubscribed('test-client-id', 'member')).toBe(true);
    });

    it('should return error for invalid payload', () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: any = {
        pluginNames: 'not-an-array',
      };

      const result = gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
    });
  });

  describe('handleGetSubscriptions', () => {
    it('should return client subscriptions', () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', 'cms');
      subscriptionManager.subscribe('test-client-id', 'member');

      const result = gateway.handleGetSubscriptions(mockSocket as Socket);

      expect(result.event).toBe(WebSocketEvent.SUBSCRIPTIONS_LIST);
      expect(result.data).toEqual(expect.arrayContaining(['cms', 'member']));
    });
  });

  describe('broadcastToPluginSubscribers', () => {
    it('should broadcast to subscribers and return count', () => {
      const testMessage = createPluginNotification(
        'cms',
        PluginEventType.UPDATED,
        { currentState: { name: 'cms', enabled: true, active: true } },
      );

      const mockSocket1 = {
        id: 'client-1',
        emit: jest.fn(),
      } as any;

      const mockSocket2 = {
        id: 'client-2',
        emit: jest.fn(),
      } as any;

      const socketsMap = new Map<string, Socket>();
      socketsMap.set('client-1', mockSocket1);
      socketsMap.set('client-2', mockSocket2);

      gateway.server = {
        sockets: {
          sockets: socketsMap,
        },
      } as any;

      subscriptionManager.subscribe('client-1', 'cms');
      subscriptionManager.subscribe('client-2', 'cms');

      const count = gateway.broadcastToPluginSubscribers('cms', testMessage);

      expect(count).toBe(2);
      expect(mockSocket1.emit).toHaveBeenCalledWith(
        WebSocketEvent.PLUGIN_NOTIFICATION,
        testMessage,
      );
      expect(mockSocket2.emit).toHaveBeenCalledWith(
        WebSocketEvent.PLUGIN_NOTIFICATION,
        testMessage,
      );
    });

    it('should return 0 when no subscribers', () => {
      const testMessage = createPluginNotification(
        'non-existent-plugin',
        PluginEventType.CREATED,
        {},
      );

      const count = gateway.broadcastToPluginSubscribers('non-existent-plugin', testMessage);

      expect(count).toBe(0);
    });
  });

  describe('getConnectionStats', () => {
    it('should delegate to subscriptionManager', () => {
      const mockStats = {
        connectedClients: 5,
        totalSubscriptions: 15,
        activePlugins: 3,
      };

      jest.spyOn(subscriptionManager, 'getStats').mockReturnValue(mockStats);

      const result = gateway.getConnectionStats();

      expect(result).toEqual(mockStats);
      expect(subscriptionManager.getStats).toHaveBeenCalled();
    });
  });
});
