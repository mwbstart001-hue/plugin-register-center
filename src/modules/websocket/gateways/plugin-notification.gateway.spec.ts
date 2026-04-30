import { Test, TestingModule } from '@nestjs/testing';
import { PluginNotificationGateway } from '../gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from '../services/subscription-manager.service';
import { WebSocketBroadcasterService } from '../services/websocket-broadcaster.service';
import { ConnectionThrottleService } from '../services/connection-throttle.service';
import { WebSocketAuthMiddleware } from '../middleware/websocket-auth.middleware';
import { PluginIdentifierResolverService, ResolvedIdentifier } from '../services/plugin-identifier-resolver.service';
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
  WebSocketError,
  isValidUUID,
  SubscriptionIdentifierType,
} from '../types/websocket.types';

const VALID_PLUGIN_ID_1 = '550e8400-e29b-41d4-a716-446655440000';
const VALID_PLUGIN_ID_2 = '550e8400-e29b-41d4-a716-446655440001';
const VALID_PLUGIN_NAME_1 = 'cms';
const VALID_PLUGIN_NAME_2 = 'member';
const INVALID_PLUGIN_ID = 'not-a-uuid';
const NON_EXISTENT_PLUGIN_NAME = 'non-existent-plugin';

const mockResolvedIdentifiers: Map<string, ResolvedIdentifier> = new Map([
  [VALID_PLUGIN_ID_1, {
    identifier: VALID_PLUGIN_ID_1,
    identifierType: SubscriptionIdentifierType.UUID,
    pluginId: VALID_PLUGIN_ID_1,
    pluginName: VALID_PLUGIN_NAME_1,
    isValid: true,
  }],
  [VALID_PLUGIN_ID_2, {
    identifier: VALID_PLUGIN_ID_2,
    identifierType: SubscriptionIdentifierType.UUID,
    pluginId: VALID_PLUGIN_ID_2,
    pluginName: VALID_PLUGIN_NAME_2,
    isValid: true,
  }],
  [VALID_PLUGIN_NAME_1, {
    identifier: VALID_PLUGIN_NAME_1,
    identifierType: SubscriptionIdentifierType.NAME,
    pluginId: VALID_PLUGIN_ID_1,
    pluginName: VALID_PLUGIN_NAME_1,
    isValid: true,
  }],
  [VALID_PLUGIN_NAME_2, {
    identifier: VALID_PLUGIN_NAME_2,
    identifierType: SubscriptionIdentifierType.NAME,
    pluginId: VALID_PLUGIN_ID_2,
    pluginName: VALID_PLUGIN_NAME_2,
    isValid: true,
  }],
]);

describe('PluginNotificationGateway', () => {
  let gateway: PluginNotificationGateway;
  let subscriptionManager: SubscriptionManagerService;
  let identifierResolver: Partial<PluginIdentifierResolverService>;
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

    identifierResolver = {
      resolveAll: jest.fn(async (identifiers: string[]) => {
        const resolved: ResolvedIdentifier[] = [];
        const invalid: ResolvedIdentifier[] = [];

        for (const id of identifiers) {
          const trimmed = id.trim();
          const resolvedItem = mockResolvedIdentifiers.get(trimmed);
          if (resolvedItem) {
            resolved.push(resolvedItem);
          } else {
            invalid.push({
              identifier: trimmed,
              identifierType: isValidUUID(trimmed) ? SubscriptionIdentifierType.UUID : SubscriptionIdentifierType.NAME,
              pluginId: '',
              pluginName: trimmed,
              isValid: false,
            });
          }
        }

        return {
          resolved,
          invalid,
          allValid: invalid.length === 0,
        };
      }),
    };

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
        {
          provide: PluginIdentifierResolverService,
          useValue: identifierResolver,
        },
      ],
    }).compile();

    gateway = module.get<PluginNotificationGateway>(PluginNotificationGateway);
    subscriptionManager = module.get<SubscriptionManagerService>(SubscriptionManagerService);

    gateway.server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('handleSubscribe', () => {
    it('should subscribe to plugins using UUID and return results with identifierType=uuid', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, VALID_PLUGIN_ID_2],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);
      expect(Array.isArray(result.data)).toBe(true);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[0].identifier).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].success).toBe(true);
      expect(data[1].pluginId).toBe(VALID_PLUGIN_ID_2);
      expect(data[1].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[1].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_2)).toBe(true);
    });

    it('should subscribe to plugins using pluginName and return results with identifierType=name', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1, VALID_PLUGIN_NAME_2],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.NAME);
      expect(data[0].identifier).toBe(VALID_PLUGIN_NAME_1);
      expect(data[0].success).toBe(true);
      expect(data[1].pluginId).toBe(VALID_PLUGIN_ID_2);
      expect(data[1].identifierType).toBe(SubscriptionIdentifierType.NAME);
      expect(data[1].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
    });

    it('should subscribe using mixed UUID and pluginName identifiers', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, VALID_PLUGIN_NAME_2],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[1].identifierType).toBe(SubscriptionIdentifierType.NAME);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_2)).toBe(true);
    });

    it('should return error for invalid payload (null)', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: any = {
        pluginNames: null,
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
    });

    it('should return INVALID_PAYLOAD error for empty plugin id', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, '', '   '],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
      expect((result.data as WebSocketError).code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);
      expect((result.data as WebSocketError).message).toContain('empty or whitespace');

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
    });

    it('should return INVALID_PAYLOAD error for non-existent plugin name', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, NON_EXISTENT_PLUGIN_NAME],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
      expect((result.data as WebSocketError).code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);
      expect((result.data as WebSocketError).message).toContain('Invalid plugin identifier');
      expect((result.data as WebSocketError).message).toContain(NON_EXISTENT_PLUGIN_NAME);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
    });

    it('should return INVALID_PAYLOAD error for mixed valid and invalid identifiers (strict mode)', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [
          VALID_PLUGIN_ID_1,
          NON_EXISTENT_PLUGIN_NAME,
          VALID_PLUGIN_NAME_1,
          INVALID_PLUGIN_ID,
        ],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
      expect((result.data as WebSocketError).code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_2)).toBe(false);
    });

    it('same plugin subscribed via different identifiers should use same pluginId internally', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload1: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1],
      };
      await gateway.handleSubscribe(mockSocket as Socket, payload1);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);

      const payload2: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1],
      };
      const result2 = await gateway.handleSubscribe(mockSocket as Socket, payload2);

      const data2 = result2.data as SubscribeResult[];
      expect(data2[0].success).toBe(true);
      expect(data2[0].message).toBe('Already subscribed');
    });
  });

  describe('handleUnsubscribe', () => {
    it('should unsubscribe using UUID and return results with identifierType=uuid', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', VALID_PLUGIN_ID_1);
      subscriptionManager.subscribe('test-client-id', VALID_PLUGIN_ID_2);

      const payload: UnsubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1],
      };

      const result = await gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.UNSUBSCRIBED);

      const data = result.data as UnsubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[0].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_2)).toBe(true);
    });

    it('should unsubscribe using pluginName and return results with identifierType=name', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', VALID_PLUGIN_ID_1);

      const payload: UnsubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1],
      };

      const result = await gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.UNSUBSCRIBED);

      const data = result.data as UnsubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.NAME);
      expect(data[0].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
    });

    it('should return error for invalid payload', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: any = {
        pluginNames: 'not-an-array',
      };

      const result = await gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
    });

    it('should return INVALID_PAYLOAD error for non-existent plugin name', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);
      subscriptionManager.subscribe('test-client-id', VALID_PLUGIN_ID_1);

      const payload: UnsubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, NON_EXISTENT_PLUGIN_NAME],
      };

      const result = await gateway.handleUnsubscribe(mockSocket as Socket, payload);

      expect(result.event).toBe(WebSocketEvent.ERROR);
      expect((result.data as WebSocketError).code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
    });
  });

  describe('identifier type detection', () => {
    it('should correctly identify UUID format identifiers', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      const data = result.data as SubscribeResult[];

      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[0].identifier).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
    });

    it('should correctly identify name format identifiers', async () => {
      subscriptionManager.registerClient(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      const data = result.data as SubscribeResult[];

      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.NAME);
      expect(data[0].identifier).toBe(VALID_PLUGIN_NAME_1);
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
    });
  });

  describe('UUID validation tests', () => {
    it('isValidUUID should return true for valid UUIDs', () => {
      expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-e29b-41d4-a716-446655440001')).toBe(true);
      expect(isValidUUID('123e4567-e89b-12d3-a456-426614174000')).toBe(true);
    });

    it('isValidUUID should return true for UUIDs with mixed case', () => {
      expect(isValidUUID('550E8400-E29B-41D4-A716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-E29b-41D4-A716-446655440000')).toBe(true);
    });

    it('isValidUUID should return false for invalid UUIDs', () => {
      expect(isValidUUID('not-a-uuid')).toBe(false);
      expect(isValidUUID('cms')).toBe(false);
      expect(isValidUUID('member')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-a716-44665544000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-a716-4466554400000')).toBe(false);
      expect(isValidUUID('')).toBe(false);
      expect(isValidUUID('   ')).toBe(false);
      expect(isValidUUID(null as any)).toBe(false);
      expect(isValidUUID(undefined as any)).toBe(false);
      expect(isValidUUID(123 as any)).toBe(false);
    });

    it('should validate UUID versions correctly', () => {
      expect(isValidUUID('550e8400-e29b-11d4-a716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-e29b-21d4-a716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-e29b-31d4-a716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
      expect(isValidUUID('550e8400-e29b-51d4-a716-446655440000')).toBe(true);
    });

    it('should reject invalid UUID variants', () => {
      expect(isValidUUID('550e8400-e29b-41d4-0716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-1716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-2716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-3716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-4716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-5716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-6716-446655440000')).toBe(false);
      expect(isValidUUID('550e8400-e29b-41d4-7716-446655440000')).toBe(false);
    });
  });
});

describe('PluginNotificationGateway - Integration Tests', () => {
  let gateway: PluginNotificationGateway;
  let subscriptionManager: SubscriptionManagerService;
  let identifierResolver: Partial<PluginIdentifierResolverService>;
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

    identifierResolver = {
      resolveAll: jest.fn(async (identifiers: string[]) => {
        const resolved: ResolvedIdentifier[] = [];
        const invalid: ResolvedIdentifier[] = [];

        for (const id of identifiers) {
          const trimmed = id.trim();
          const resolvedItem = mockResolvedIdentifiers.get(trimmed);
          if (resolvedItem) {
            resolved.push(resolvedItem);
          } else {
            invalid.push({
              identifier: trimmed,
              identifierType: isValidUUID(trimmed) ? SubscriptionIdentifierType.UUID : SubscriptionIdentifierType.NAME,
              pluginId: '',
              pluginName: trimmed,
              isValid: false,
            });
          }
        }

        return {
          resolved,
          invalid,
          allValid: invalid.length === 0,
        };
      }),
    };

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
        {
          provide: PluginIdentifierResolverService,
          useValue: identifierResolver,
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
    it('should authenticate with valid token and subscribe using UUID', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });

      gateway.handleConnection(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, VALID_PLUGIN_ID_2],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[0].success).toBe(true);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
    });

    it('should authenticate with valid token and subscribe using pluginName', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      gateway.handleConnection(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].pluginId).toBe(VALID_PLUGIN_ID_1);
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.NAME);
      expect(data[0].success).toBe(true);
    });

    it('should reject subscription with non-existent plugin name', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      gateway.handleConnection(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, NON_EXISTENT_PLUGIN_NAME],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.ERROR);

      const errorData = result.data as WebSocketError;
      expect(errorData.code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);
      expect(errorData.message).toContain('Invalid plugin identifier');
    });

    it('should authenticate and unsubscribe using pluginName', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      const authSuccess = await authenticateSocket(mockSocket, token);
      expect(authSuccess).toBe(true);

      gateway.handleConnection(mockSocket as Socket);

      subscriptionManager.subscribe('test-client-id', VALID_PLUGIN_ID_1);

      const payload: UnsubscribePayload = {
        pluginNames: [VALID_PLUGIN_NAME_1],
      };

      const result = await gateway.handleUnsubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.UNSUBSCRIBED);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
    });
  });

  describe('mixed identifier subscription scenarios', () => {
    it('should subscribe using both UUID and pluginName in same request', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      await authenticateSocket(mockSocket, token);
      gateway.handleConnection(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, VALID_PLUGIN_NAME_2],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.SUBSCRIBED);

      const data = result.data as SubscribeResult[];
      expect(data[0].identifierType).toBe(SubscriptionIdentifierType.UUID);
      expect(data[1].identifierType).toBe(SubscriptionIdentifierType.NAME);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(true);
      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_2)).toBe(true);
    });

    it('should fail strict mode when any identifier is invalid', async () => {
      const token = generateToken(testUser);
      mockSocket.handshake!.auth = { token };

      await authenticateSocket(mockSocket, token);
      gateway.handleConnection(mockSocket as Socket);

      const payload: SubscribePayload = {
        pluginNames: [VALID_PLUGIN_ID_1, VALID_PLUGIN_NAME_1, NON_EXISTENT_PLUGIN_NAME],
      };

      const result = await gateway.handleSubscribe(mockSocket as Socket, payload);
      expect(result.event).toBe(WebSocketEvent.ERROR);
      expect((result.data as WebSocketError).code).toBe(WebSocketErrorCodes.INVALID_PAYLOAD);

      expect(subscriptionManager.isSubscribed('test-client-id', VALID_PLUGIN_ID_1)).toBe(false);
    });
  });
});
