import { Test, TestingModule } from '@nestjs/testing';
import { WebSocketBroadcasterService } from './websocket-broadcaster.service';
import { WebSocketMessage, PluginEventData, PluginEventType, createPluginNotification } from '../types/websocket.types';

const VALID_PLUGIN_ID = '550e8400-e29b-41d4-a716-446655440000';
const PLUGIN_NAME = 'cms';

describe('WebSocketBroadcasterService', () => {
  let service: WebSocketBroadcasterService;
  let mockSocket1: { id: string; emit: jest.Mock };
  let mockSocket2: { id: string; emit: jest.Mock };
  let mockServer: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WebSocketBroadcasterService],
    }).compile();

    service = module.get<WebSocketBroadcasterService>(WebSocketBroadcasterService);

    mockSocket1 = {
      id: 'client-1',
      emit: jest.fn(),
    };
    mockSocket2 = {
      id: 'client-2',
      emit: jest.fn(),
    };

    const socketsMap = new Map<string, any>();
    socketsMap.set('client-1', mockSocket1);
    socketsMap.set('client-2', mockSocket2);

    mockServer = {
      sockets: {
        sockets: socketsMap,
      },
    } as any;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('setServer and getServer', () => {
    it('should set and get server', () => {
      expect(service.getServer()).toBeNull();

      service.setServer(mockServer);

      expect(service.getServer()).toBe(mockServer);
    });
  });

  describe('isServerReady', () => {
    it('should return false when server not set', () => {
      expect(service.isServerReady()).toBe(false);
    });

    it('should return true when server is set', () => {
      service.setServer(mockServer);
      expect(service.isServerReady()).toBe(true);
    });
  });

  describe('broadcastToPluginSubscribers', () => {
    beforeEach(() => {
      service.setServer(mockServer);
    });

    it('should broadcast to all specified clients', () => {
      const event: WebSocketMessage<PluginEventData> = createPluginNotification(
        VALID_PLUGIN_ID,
        PLUGIN_NAME,
        PluginEventType.UPDATED,
        {
          currentState: { name: PLUGIN_NAME, enabled: true, active: true, priority: 10 },
        },
      );

      const subscriberIds = ['client-1', 'client-2'];

      const count = service.broadcastToPluginSubscribers(VALID_PLUGIN_ID, event, subscriberIds);

      expect(count).toBe(2);
      expect(mockSocket1.emit).toHaveBeenCalledWith('plugin:notification', event);
      expect(mockSocket2.emit).toHaveBeenCalledWith('plugin:notification', event);
    });

    it('should return 0 when no subscriber ids provided', () => {
      const event: WebSocketMessage<PluginEventData> = createPluginNotification(
        VALID_PLUGIN_ID,
        PLUGIN_NAME,
        PluginEventType.UPDATED,
        {},
      );

      const count = service.broadcastToPluginSubscribers(VALID_PLUGIN_ID, event, []);

      expect(count).toBe(0);
    });

    it('should return 0 when server not ready', () => {
      const newService = new WebSocketBroadcasterService();
      const event: WebSocketMessage<PluginEventData> = createPluginNotification(
        VALID_PLUGIN_ID,
        PLUGIN_NAME,
        PluginEventType.UPDATED,
        {},
      );

      const count = newService.broadcastToPluginSubscribers(VALID_PLUGIN_ID, event, ['client-1']);

      expect(count).toBe(0);
    });

    it('should only broadcast to existing clients', () => {
      const event: WebSocketMessage<PluginEventData> = createPluginNotification(
        VALID_PLUGIN_ID,
        PLUGIN_NAME,
        PluginEventType.UPDATED,
        {},
      );

      const subscriberIds = ['client-1', 'non-existent-client', 'client-2'];

      const count = service.broadcastToPluginSubscribers(VALID_PLUGIN_ID, event, subscriberIds);

      expect(count).toBe(2);
      expect(mockSocket1.emit).toHaveBeenCalled();
      expect(mockSocket2.emit).toHaveBeenCalled();
    });
  });

  describe('broadcastToClient', () => {
    beforeEach(() => {
      service.setServer(mockServer);
    });

    it('should broadcast to specific client', () => {
      const testData = { message: 'test data' };

      const result = service.broadcastToClient('client-1', 'test:event', testData);

      expect(result).toBe(true);
      expect(mockSocket1.emit).toHaveBeenCalledWith('test:event', testData);
    });

    it('should return false when client not found', () => {
      const result = service.broadcastToClient('non-existent', 'test:event', {});

      expect(result).toBe(false);
    });

    it('should return false when server not set', () => {
      const newService = new WebSocketBroadcasterService();
      const result = newService.broadcastToClient('client-1', 'test:event', {});

      expect(result).toBe(false);
    });
  });

  describe('getConnectedClientCount', () => {
    it('should return 0 when server not set', () => {
      expect(service.getConnectedClientCount()).toBe(0);
    });

    it('should return number of connected clients', () => {
      service.setServer(mockServer);

      const count = service.getConnectedClientCount();

      expect(count).toBe(2);
    });
  });

  describe('getClientById', () => {
    beforeEach(() => {
      service.setServer(mockServer);
    });

    it('should return client by id', () => {
      const client = service.getClientById('client-1');

      expect(client).toBe(mockSocket1);
    });

    it('should return null when client not found', () => {
      const client = service.getClientById('non-existent');

      expect(client).toBeNull();
    });

    it('should return null when server not set', () => {
      const newService = new WebSocketBroadcasterService();
      const client = newService.getClientById('client-1');

      expect(client).toBeNull();
    });
  });
});
