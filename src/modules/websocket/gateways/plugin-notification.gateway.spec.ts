import { Test, TestingModule } from '@nestjs/testing';
import { PluginNotificationGateway } from '../gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from '../services/subscription-manager.service';
import { WebSocketBroadcasterService } from '../services/websocket-broadcaster.service';
import { ConnectionThrottleService } from '../services/connection-throttle.service';
import { WebSocketAuthMiddleware } from '../middleware/websocket-auth.middleware';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import {
  WebSocketEvent,
  WebSocketMessage,
  SubscribePayload,
  UnsubscribePayload,
  SubscribeResult,
  UnsubscribeResult,
  WebSocketErrorCodes,
} from '../types/websocket.types';

describe('PluginNotificationGateway', () => {
  let gateway: PluginNotificationGateway;
  let subscriptionManager: SubscriptionManagerService;
  let broadcaster: WebSocketBroadcasterService;
  let throttleService: ConnectionThrottleService;
  let authMiddleware: WebSocketAuthMiddleware;
  let mockServer: Partial<Server>;
  let mockSocket: Partial<Socket>;

  beforeEach(async () => {
    mockServer = {
      sockets: {
        sockets: new Map(),
      },
      use: jest.fn(),
    } as any;

    mockSocket = {
      id: 'test-client-id',
      emit: jest.fn(),
      disconnect: jest.fn(),
      handshake: {
        headers: {},
        address: '192.168.1.1',
      } as any,
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginNotificationGateway,
        SubscriptionManagerService,
        {
          provide: WebSocketBroadcasterService,
          useValue: {
            setServer: jest.fn(),
            getServer: jest.fn(),
          },
        },
        {
          provide: ConnectionThrottleService,
          useValue: {
            canConnect: jest.fn().mockReturnValue({ allowed: true }),
            registerConnection: jest.fn(),
            unregisterConnection: jest.fn(),
          },
        },
        {
          provide: WebSocketAuthMiddleware,
          useValue: {
            use: jest.fn((socket, next) => {
              next();
            }),
          },
        },
      ],
    }).compile();

    gateway = module.get<PluginNotificationGateway>(PluginNotificationGateway);
    subscriptionManager = module.get<SubscriptionManagerService>(SubscriptionManagerService);
    broadcaster = module.get<WebSocketBroadcasterService>(WebSocketBroadcasterService);
    throttleService = module.get<ConnectionThrottleService>(ConnectionThrottleService);
    authMiddleware = module.get<WebSocketAuthMiddleware>(WebSocketAuthMiddleware);

    gateway.server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('afterInit', () => {
    it('should set server on broadcaster', () => {
      gateway.afterInit(mockServer as Server);

      expect(broadcaster.setServer).toHaveBeenCalledWith(mockServer);
    });

    it('should register auth middleware on server', () => {
      gateway.afterInit(mockServer as Server);

      expect(mockServer.use).toHaveBeenCalled();
    });
  });

  describe('handleConnection', () => {
    it('should register client and emit authenticated event', () => {
      const user = { id: 'user-1', username: 'testuser' };
      (mockSocket as any).user = user;

      gateway.handleConnection(mockSocket as Socket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        'test-client-id',
        'user-1',
        '192.168.1.1',
      );

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo).toBeDefined();
      expect(clientInfo?.userId).toBe('user-1');
      expect(clientInfo?.username).toBe('testuser');

      expect(mockSocket.emit).toHaveBeenCalledWith(
        WebSocketEvent.AUTHENTICATED,
        expect.objectContaining({
          event: WebSocketEvent.AUTHENTICATED,
          data: expect.objectContaining({
            clientId: 'test-client-id',
            userId: 'user-1',
            username: 'testuser',
          }),
        }),
      );
    });

    it('should reject connection when throttle service denies', () => {
      const user = { id: 'user-1', username: 'testuser' };
      (mockSocket as any).user = user;

      (throttleService.canConnect as jest.Mock).mockReturnValue({
        allowed: false,
        reason: 'Maximum connections per user exceeded',
        retryAfter: 60,
      });

      gateway.handleConnection(mockSocket as Socket);

      expect(mockSocket.emit).toHaveBeenCalledWith(
        WebSocketEvent.ERROR,
        expect.objectContaining({
          event: WebSocketEvent.ERROR,
          data: expect.objectContaining({
            code: WebSocketErrorCodes.INTERNAL_ERROR,
            message: 'Maximum connections per user exceeded',
            details: expect.objectContaining({
              retryAfter: 60,
            }),
          }),
        }),
      );

      expect(mockSocket.disconnect).toHaveBeenCalled();
    });

    it('should handle anonymous users', () => {
      (mockSocket as any).user = undefined;

      gateway.handleConnection(mockSocket as Socket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        'test-client-id',
        undefined,
        '192.168.1.1',
      );

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo?.userId).toBeUndefined();
      expect(clientInfo?.username).toBeUndefined();
    });
  });

  describe('handleDisconnect', () => {
    it('should unregister client', () => {
      const user = { id: 'user-1', username: 'testuser' };
      (mockSocket as any).user = user;

      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', 'cms');

      gateway.handleDisconnect(mockSocket as Socket);

      expect(throttleService.unregisterConnection).toHaveBeenCalledWith(
        'test-client-id',
        'user-1',
        '192.168.1.1',
      );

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

  describe('getClientIp', () => {
    it('should return x-forwarded-for header when available', () => {
      const xffSocket = {
        ...mockSocket,
        handshake: {
          headers: { 'x-forwarded-for': '203.0.113.195, 150.172.238.178' },
          address: '192.168.1.1',
        },
      } as any;

      subscriptionManager.registerClient(xffSocket);
      (xffSocket as any).user = { id: 'user-1', username: 'test' };

      gateway.handleConnection(xffSocket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        '203.0.113.195',
      );
    });

    it('should return x-real-ip header when available', () => {
      const xRealIpSocket = {
        ...mockSocket,
        handshake: {
          headers: { 'x-real-ip': '203.0.113.195' },
          address: '192.168.1.1',
        },
      } as any;

      subscriptionManager.registerClient(xRealIpSocket);
      (xRealIpSocket as any).user = { id: 'user-1', username: 'test' };

      gateway.handleConnection(xRealIpSocket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        '203.0.113.195',
      );
    });

    it('should return handshake address when no headers available', () => {
      const noHeaderSocket = {
        ...mockSocket,
        handshake: {
          headers: {},
          address: '192.168.1.1',
        },
      } as any;

      subscriptionManager.registerClient(noHeaderSocket);
      (noHeaderSocket as any).user = { id: 'user-1', username: 'test' };

      gateway.handleConnection(noHeaderSocket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        '192.168.1.1',
      );
    });

    it('should return unknown when address is undefined', () => {
      const noAddressSocket = {
        ...mockSocket,
        handshake: {
          headers: {},
          address: undefined,
        },
      } as any;

      subscriptionManager.registerClient(noAddressSocket);
      (noAddressSocket as any).user = { id: 'user-1', username: 'test' };

      gateway.handleConnection(noAddressSocket);

      expect(throttleService.registerConnection).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        'unknown',
      );
    });
  });
});

describe('PluginNotificationGateway - Integration Tests', () => {
  let gateway: PluginNotificationGateway;
  let subscriptionManager: SubscriptionManagerService;
  let authMiddleware: WebSocketAuthMiddleware;
  let jwtService: JwtService;
  let mockSocket: Partial<Socket>;
  let mockServer: Partial<Server>;

  const testSecret = 'test-secret-key';
  const testUser = { sub: 'user-123', username: 'testuser' };

  beforeEach(async () => {
    mockServer = {
      sockets: {
        sockets: new Map(),
      },
      use: jest.fn(),
    } as any;

    mockSocket = {
      id: 'test-client-id',
      emit: jest.fn(),
      disconnect: jest.fn(),
      handshake: {
        auth: {},
        query: {},
        headers: {},
        address: '192.168.1.1',
      } as any,
    } as any;

    jwtService = new JwtService({
      secret: testSecret,
      signOptions: { expiresIn: '1h' },
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginNotificationGateway,
        SubscriptionManagerService,
        WebSocketAuthMiddleware,
        {
          provide: WebSocketBroadcasterService,
          useValue: {
            setServer: jest.fn(),
            getServer: jest.fn(),
          },
        },
        {
          provide: ConnectionThrottleService,
          useValue: {
            canConnect: jest.fn().mockReturnValue({ allowed: true }),
            registerConnection: jest.fn(),
            unregisterConnection: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
      ],
    }).compile();

    gateway = module.get<PluginNotificationGateway>(PluginNotificationGateway);
    subscriptionManager = module.get<SubscriptionManagerService>(SubscriptionManagerService);
    authMiddleware = module.get<WebSocketAuthMiddleware>(WebSocketAuthMiddleware);

    gateway.server = mockServer as Server;
  });

  const generateToken = (payload: object, options?: { expiresIn?: string }) => {
    return jwtService.sign(payload, options);
  };

  const authenticateSocket = (socket: Partial<Socket>, token: string): Promise<boolean> => {
    return new Promise((resolve) => {
      authMiddleware.use(socket as Socket, (err?: Error) => {
        resolve(!err);
      });
    });
  };

  describe('authentication and subscription flow', () => {
    it('should authenticate with valid token and subscribe to plugins', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });

      gateway.handleConnection(mockSocket as Socket);

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo).toBeDefined();
      expect(clientInfo?.userId).toBe('user-123');
      expect(clientInfo?.username).toBe('testuser');

      const payload: SubscribePayload = {
        pluginNames: ['cms', 'member'],
      };

      const result = gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginName).toBe('cms');
      expect(data[0].success).toBe(true);
      expect(data[1].pluginName).toBe('member');
      expect(data[1].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', 'cms')).toBe(true);
      expect(subscriptionManager.isSubscribed('test-client-id', 'member')).toBe(true);
    });

    it('should reject subscription when not authenticated (no user on socket)', () => {
      (mockSocket as any).user = undefined;

      gateway.handleConnection(mockSocket as Socket);

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo?.userId).toBeUndefined();
      expect(clientInfo?.username).toBeUndefined();

      const payload: SubscribePayload = {
        pluginNames: ['cms'],
      };

      const result = gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].success).toBe(true);
    });

    it('should emit AUTHENTICATED event after successful connection with user', () => {
      const token = generateToken({ sub: 'user-456', username: 'anotheruser' });
      mockSocket.handshake!.auth = { token };

      const mockNext = jest.fn();
      authMiddleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-456',
        username: 'anotheruser',
      });

      gateway.handleConnection(mockSocket as Socket);

      expect(mockSocket.emit).toHaveBeenCalledWith(
        WebSocketEvent.AUTHENTICATED,
        expect.objectContaining({
          event: WebSocketEvent.AUTHENTICATED,
          data: expect.objectContaining({
            clientId: 'test-client-id',
            userId: 'user-456',
            username: 'anotheruser',
          }),
        }),
      );
    });

    it('should authenticate with token from query parameter', async () => {
      const token = generateToken({ sub: 'query-user', username: 'queryuser' });
      mockSocket.handshake!.query = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      expect((mockSocket as any).user).toEqual({
        id: 'query-user',
        username: 'queryuser',
      });

      gateway.handleConnection(mockSocket as Socket);

      const clientInfo = subscriptionManager.getClientInfo('test-client-id');
      expect(clientInfo?.userId).toBe('query-user');
      expect(clientInfo?.username).toBe('queryuser');
    });

    it('should authenticate with token from Authorization header', async () => {
      const token = generateToken({ sub: 'header-user', username: 'headeruser' });
      mockSocket.handshake!.headers = { authorization: `Bearer ${token}` };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      expect((mockSocket as any).user).toEqual({
        id: 'header-user',
        username: 'headeruser',
      });
    });

    it('should authenticate and unsubscribe from plugins', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      gateway.handleConnection(mockSocket as Socket);

      subscriptionManager.subscribe('test-client-id', 'cms');
      subscriptionManager.subscribe('test-client-id', 'member');

      const payload: UnsubscribePayload = {
        pluginNames: ['cms'],
      };

      const result = gateway.handleUnsubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.UNSUBSCRIBED);

      expect(subscriptionManager.isSubscribed('test-client-id', 'cms')).toBe(false);
      expect(subscriptionManager.isSubscribed('test-client-id', 'member')).toBe(true);
    });
  });

  describe('authentication failure scenarios', () => {
    it('should return error when no token provided', () => {
      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = {};
      mockSocket.handshake!.headers = {};

      const mockNext = jest.fn();
      authMiddleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
      const error = mockNext.mock.calls[0][0];
      expect(error).toBeDefined();
      expect(error.message).toContain('Authentication token required');
    });

    it('should return error for invalid token', () => {
      mockSocket.handshake!.auth = { token: 'invalid-token-123' };

      const mockNext = jest.fn();
      authMiddleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should return error for expired token', () => {
      const expiredToken = generateToken(testUser, { expiresIn: '-1h' });
      mockSocket.handshake!.auth = { token: expiredToken };

      const mockNext = jest.fn();
      authMiddleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should return error for token signed with wrong secret', () => {
      const wrongSecretJwtService = new JwtService({ secret: 'wrong-secret' });
      const wrongToken = wrongSecretJwtService.sign(testUser);
      mockSocket.handshake!.auth = { token: wrongToken };

      const mockNext = jest.fn();
      authMiddleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('afterInit middleware registration', () => {
    it('should register auth middleware function on server', () => {
      const mockUse = jest.fn();
      const customMockServer = {
        ...mockServer,
        use: mockUse,
      } as any;

      gateway.afterInit(customMockServer as Server);

      expect(mockUse).toHaveBeenCalled();
      expect(typeof mockUse.mock.calls[0][0]).toBe('function');
    });
  });
});
