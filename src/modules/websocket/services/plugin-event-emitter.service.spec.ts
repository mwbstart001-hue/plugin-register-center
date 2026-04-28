import { Test, TestingModule } from '@nestjs/testing';
import { PluginEventEmitterService } from './plugin-event-emitter.service';
import { WebSocketBroadcasterService } from './websocket-broadcaster.service';
import { SubscriptionManagerService } from './subscription-manager.service';
import {
  PluginEventType,
  PluginState,
  PluginEventDetails,
} from '../types/websocket.types';

const VALID_PLUGIN_ID = '550e8400-e29b-41d4-a716-446655440000';
const PLUGIN_NAME = 'cms';

describe('PluginEventEmitterService', () => {
  let service: PluginEventEmitterService;
  let broadcaster: WebSocketBroadcasterService;
  let subscriptionManager: SubscriptionManagerService;
  let mockBroadcast: jest.Mock;
  let mockGetSubscribers: jest.Mock;

  beforeEach(async () => {
    mockBroadcast = jest.fn();
    mockGetSubscribers = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginEventEmitterService,
        {
          provide: WebSocketBroadcasterService,
          useValue: {
            broadcastToPluginSubscribers: mockBroadcast,
          },
        },
        {
          provide: SubscriptionManagerService,
          useValue: {
            getPluginSubscribers: mockGetSubscribers,
            getStats: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PluginEventEmitterService>(PluginEventEmitterService);
    broadcaster = module.get<WebSocketBroadcasterService>(WebSocketBroadcasterService);
    subscriptionManager = module.get<SubscriptionManagerService>(SubscriptionManagerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('emitPluginCreated', () => {
    it('should emit CREATED event with pluginId and pluginName', () => {
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
        version: '1.0.0',
        description: 'Test CMS plugin',
      };
      const metadata = { reason: 'new feature' };
      const subscriberIds = ['client-1', 'client-2'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginCreated(VALID_PLUGIN_ID, PLUGIN_NAME, currentState, metadata);

      expect(result).toBe(2);
      expect(mockGetSubscribers).toHaveBeenCalledWith(VALID_PLUGIN_ID);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          event: 'plugin:notification',
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.CREATED,
            details: expect.objectContaining({
              currentState,
              metadata,
              changedFields: ['name', 'enabled', 'priority'],
            }),
          }),
        }),
        subscriberIds,
      );
    });

    it('should return 0 when no subscribers', () => {
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
      };

      mockGetSubscribers.mockReturnValue([]);

      const result = service.emitPluginCreated(VALID_PLUGIN_ID, PLUGIN_NAME, currentState);

      expect(result).toBe(0);
      expect(mockBroadcast).not.toHaveBeenCalled();
    });
  });

  describe('emitPluginUpdated', () => {
    it('should emit UPDATED event with changed fields', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: false,
        active: false,
        priority: 10,
        version: '1.0.0',
        description: 'Old description',
      };
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
        version: '1.1.0',
        description: 'New description',
      };
      const changedFields = ['enabled', 'version', 'description'];
      const subscriberIds = ['client-1'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(1);

      const result = service.emitPluginUpdated(
        VALID_PLUGIN_ID,
        PLUGIN_NAME,
        previousState,
        currentState,
        changedFields,
      );

      expect(result).toBe(1);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.UPDATED,
            details: expect.objectContaining({
              previousState,
              currentState,
              changedFields,
            }),
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginDeleted', () => {
    it('should emit DELETED event', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: true,
        priority: 10,
        version: '1.0.0',
        description: 'CMS plugin',
      };
      const subscriberIds = ['client-1', 'client-2', 'client-3'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(3);

      const result = service.emitPluginDeleted(VALID_PLUGIN_ID, PLUGIN_NAME, previousState);

      expect(result).toBe(3);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.DELETED,
            details: expect.objectContaining({
              previousState,
            }),
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginEnabled', () => {
    it('should emit ENABLED event', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: false,
        active: false,
        priority: 10,
      };
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
      };
      const subscriberIds = ['client-1', 'client-2'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginEnabled(VALID_PLUGIN_ID, PLUGIN_NAME, previousState, currentState);

      expect(result).toBe(2);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.ENABLED,
            details: expect.objectContaining({
              previousState,
              currentState,
              changedFields: ['enabled'],
            }),
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginDisabled', () => {
    it('should emit DISABLED event', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: true,
        priority: 10,
      };
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: false,
        active: false,
        priority: 10,
      };
      const subscriberIds = ['client-1'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(1);

      const result = service.emitPluginDisabled(VALID_PLUGIN_ID, PLUGIN_NAME, previousState, currentState);

      expect(result).toBe(1);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.DISABLED,
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginPublished', () => {
    it('should emit PUBLISHED event', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
      };
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: true,
        priority: 10,
      };
      const subscriberIds = ['client-1', 'client-2', 'client-3', 'client-4'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(4);

      const result = service.emitPluginPublished(VALID_PLUGIN_ID, PLUGIN_NAME, previousState, currentState);

      expect(result).toBe(4);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.PUBLISHED,
            details: expect.objectContaining({
              changedFields: ['active'],
            }),
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginUnpublished', () => {
    it('should emit UNPUBLISHED event', () => {
      const previousState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: true,
        priority: 10,
      };
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: false,
        priority: 10,
      };
      const subscriberIds = ['client-1', 'client-2'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginUnpublished(VALID_PLUGIN_ID, PLUGIN_NAME, previousState, currentState);

      expect(result).toBe(2);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.UNPUBLISHED,
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitPluginVersionChanged', () => {
    it('should emit VERSION_CHANGED event', () => {
      const newVersion = '1.2.0';
      const currentState: PluginState = {
        name: PLUGIN_NAME,
        enabled: true,
        active: true,
        priority: 10,
        version: '1.2.0',
      };
      const subscriberIds = ['client-1', 'client-2'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginVersionChanged(VALID_PLUGIN_ID, PLUGIN_NAME, newVersion, currentState);

      expect(result).toBe(2);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType: PluginEventType.VERSION_CHANGED,
            details: expect.objectContaining({
              currentState,
              metadata: expect.objectContaining({
                newVersion: '1.2.0',
              }),
            }),
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('emitCustomEvent', () => {
    it('should emit custom event type', () => {
      const eventType = PluginEventType.UPDATED;
      const details: PluginEventDetails = {
        currentState: {
          name: PLUGIN_NAME,
          enabled: true,
          active: true,
          priority: 10,
        },
        metadata: { custom: 'data' },
      };
      const subscriberIds = ['client-1'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(1);

      const result = service.emitCustomEvent(VALID_PLUGIN_ID, PLUGIN_NAME, eventType, details);

      expect(result).toBe(1);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: PLUGIN_NAME,
            eventType,
            details,
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('plugin rename scenario', () => {
    it('should broadcast to same pluginId subscribers even when pluginName changes', () => {
      const originalPluginName = 'cms';
      const newPluginName = 'cms-v2';
      const currentState: PluginState = {
        name: newPluginName,
        enabled: true,
        active: true,
        priority: 10,
        version: '1.0.0',
      };
      const subscriberIds = ['client-1', 'client-2'];

      mockGetSubscribers.mockReturnValue(subscriberIds);
      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginUpdated(
        VALID_PLUGIN_ID,
        newPluginName,
        { ...currentState, name: originalPluginName },
        currentState,
        ['name'],
      );

      expect(result).toBe(2);
      expect(mockGetSubscribers).toHaveBeenCalledWith(VALID_PLUGIN_ID);
      expect(mockBroadcast).toHaveBeenCalledWith(
        VALID_PLUGIN_ID,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginId: VALID_PLUGIN_ID,
            pluginName: newPluginName,
            eventType: PluginEventType.UPDATED,
          }),
        }),
        subscriberIds,
      );
    });
  });

  describe('getStats', () => {
    it('should delegate to subscriptionManager.getStats', () => {
      const mockStats = {
        connectedClients: 10,
        totalSubscriptions: 25,
        activePlugins: 5,
      };

      jest.spyOn(subscriptionManager, 'getStats').mockReturnValue(mockStats);

      const result = service.getStats();

      expect(result).toEqual(mockStats);
      expect(subscriptionManager.getStats).toHaveBeenCalled();
    });
  });
});
