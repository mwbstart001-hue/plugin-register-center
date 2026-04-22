import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionManagerService } from './subscription-manager.service';

describe('SubscriptionManagerService', () => {
  let service: SubscriptionManagerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SubscriptionManagerService],
    }).compile();

    service = module.get<SubscriptionManagerService>(SubscriptionManagerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('subscribe', () => {
    it('should subscribe a client to a plugin', () => {
      const clientId = 'client-1';
      const pluginName = 'cms';

      const result = service.subscribe(clientId, pluginName);

      expect(result).toBe(true);
      expect(service.isSubscribed(clientId, pluginName)).toBe(true);
    });

    it('should return false if already subscribed', () => {
      const clientId = 'client-1';
      const pluginName = 'cms';

      service.subscribe(clientId, pluginName);
      const result = service.subscribe(clientId, pluginName);

      expect(result).toBe(false);
    });

    it('should allow multiple subscriptions per client', () => {
      const clientId = 'client-1';

      service.subscribe(clientId, 'cms');
      service.subscribe(clientId, 'member');

      expect(service.isSubscribed(clientId, 'cms')).toBe(true);
      expect(service.isSubscribed(clientId, 'member')).toBe(true);
      expect(service.getClientSubscriptions(clientId)).toHaveLength(2);
    });

    it('should track plugin subscribers', () => {
      const pluginName = 'cms';

      service.subscribe('client-1', pluginName);
      service.subscribe('client-2', pluginName);

      const subscribers = service.getPluginSubscribers(pluginName);
      expect(subscribers).toHaveLength(2);
      expect(subscribers).toContain('client-1');
      expect(subscribers).toContain('client-2');
    });
  });

  describe('subscribeMultiple', () => {
    it('should subscribe to multiple plugins at once', () => {
      const clientId = 'client-1';
      const plugins = ['cms', 'member', 'analytics'];

      const results = service.subscribeMultiple(clientId, plugins);

      expect(results.get('cms')).toBe(true);
      expect(results.get('member')).toBe(true);
      expect(results.get('analytics')).toBe(true);
      expect(service.getClientSubscriptions(clientId)).toHaveLength(3);
    });
  });

  describe('unsubscribe', () => {
    it('should unsubscribe a client from a plugin', () => {
      const clientId = 'client-1';
      const pluginName = 'cms';

      service.subscribe(clientId, pluginName);
      const result = service.unsubscribe(clientId, pluginName);

      expect(result).toBe(true);
      expect(service.isSubscribed(clientId, pluginName)).toBe(false);
    });

    it('should return false if not subscribed', () => {
      const clientId = 'client-1';
      const pluginName = 'cms';

      const result = service.unsubscribe(clientId, pluginName);

      expect(result).toBe(false);
    });

    it('should update plugin subscribers after unsubscribe', () => {
      const pluginName = 'cms';

      service.subscribe('client-1', pluginName);
      service.subscribe('client-2', pluginName);

      service.unsubscribe('client-1', pluginName);

      const subscribers = service.getPluginSubscribers(pluginName);
      expect(subscribers).toHaveLength(1);
      expect(subscribers).not.toContain('client-1');
    });
  });

  describe('unsubscribeMultiple', () => {
    it('should unsubscribe from multiple plugins at once', () => {
      const clientId = 'client-1';

      service.subscribe(clientId, 'cms');
      service.subscribe(clientId, 'member');

      const results = service.unsubscribeMultiple(clientId, ['cms', 'member']);

      expect(results.get('cms')).toBe(true);
      expect(results.get('member')).toBe(true);
      expect(service.getClientSubscriptions(clientId)).toHaveLength(0);
    });
  });

  describe('registerClient', () => {
    it('should register a new client', () => {
      const mockSocket = {
        id: 'client-1',
        user: { id: 'user-1', username: 'testuser' },
      } as any;

      service.registerClient(mockSocket);

      const info = service.getClientInfo('client-1');
      expect(info).toBeDefined();
      expect(info?.clientId).toBe('client-1');
      expect(info?.userId).toBe('user-1');
      expect(info?.username).toBe('testuser');
    });
  });

  describe('unregisterClient', () => {
    it('should unregister a client and clear all subscriptions', () => {
      const clientId = 'client-1';

      service.subscribe(clientId, 'cms');
      service.subscribe(clientId, 'member');

      const cleared = service.unregisterClient(clientId);

      expect(cleared).toEqual(['cms', 'member']);
      expect(service.getClientSubscriptions(clientId)).toHaveLength(0);
      expect(service.getClientInfo(clientId)).toBeUndefined();
    });

    it('should update plugin subscribers when client unregisters', () => {
      const pluginName = 'cms';

      service.subscribe('client-1', pluginName);
      service.subscribe('client-2', pluginName);

      service.unregisterClient('client-1');

      const subscribers = service.getPluginSubscribers(pluginName);
      expect(subscribers).toHaveLength(1);
      expect(subscribers).toContain('client-2');
    });
  });

  describe('getStats', () => {
    it('should return correct stats', () => {
      const mockSocket1 = { id: 'client-1', user: { id: 'user-1', username: 'user1' } } as any;
      const mockSocket2 = { id: 'client-2', user: { id: 'user-2', username: 'user2' } } as any;

      service.registerClient(mockSocket1);
      service.registerClient(mockSocket2);

      service.subscribe('client-1', 'cms');
      service.subscribe('client-1', 'member');
      service.subscribe('client-2', 'cms');

      const stats = service.getStats();

      expect(stats.connectedClients).toBe(2);
      expect(stats.totalSubscriptions).toBe(3);
      expect(stats.activePlugins).toBe(2);
    });
  });

  describe('getClientSubscriptions', () => {
    it('should return empty array for unknown client', () => {
      const subscriptions = service.getClientSubscriptions('unknown-client');
      expect(subscriptions).toEqual([]);
    });
  });

  describe('getPluginSubscribers', () => {
    it('should return empty array for plugin with no subscribers', () => {
      const subscribers = service.getPluginSubscribers('unknown-plugin');
      expect(subscribers).toEqual([]);
    });
  });
});
