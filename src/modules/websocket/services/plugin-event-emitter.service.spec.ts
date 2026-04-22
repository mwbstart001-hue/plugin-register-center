import { Test, TestingModule } from '@nestjs/testing';
import { PluginEventEmitterService } from './plugin-event-emitter.service';
import { PluginNotificationGateway } from '../gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from './subscription-manager.service';
import {
  PluginEventType,
  PluginState,
  PluginEventDetails,
} from '../types/websocket.types';

describe('PluginEventEmitterService', () => {
  let service: PluginEventEmitterService;
  let gateway: PluginNotificationGateway;
  let mockBroadcast: jest.Mock;

  beforeEach(async () => {
    mockBroadcast = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginEventEmitterService,
        {
          provide: PluginNotificationGateway,
          useValue: {
            broadcastToPluginSubscribers: mockBroadcast,
            getConnectionStats: jest.fn(),
          },
        },
        SubscriptionManagerService,
      ],
    }).compile();

    service = module.get<PluginEventEmitterService>(PluginEventEmitterService);
    gateway = module.get<PluginNotificationGateway>(PluginNotificationGateway);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('emitPluginCreated', () => {
    it('should emit CREATED event', () => {
      const pluginName = 'cms';
      const currentState: PluginState = {
        name: 'cms',
        enabled: true,
        active: false,
        priority: 10,
        version: '1.0.0',
        description: 'Test CMS plugin',
      };
      const metadata = { reason: 'new feature' };

      mockBroadcast.mockReturnValue(5);

      const result = service.emitPluginCreated(pluginName, currentState, metadata);

      expect(result).toBe(5);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          event: 'plugin:notification',
          data: expect.objectContaining({
            pluginName: 'cms',
            eventType: PluginEventType.CREATED,
            details: expect.objectContaining({
              currentState,
              metadata,
              changedFields: ['name', 'enabled', 'priority'],
            }),
          }),
        }),
      );
    });
  });

  describe('emitPluginUpdated', () => {
    it('should emit UPDATED event with changed fields', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: false,
        active: false,
        priority: 10,
        version: '1.0.0',
        description: 'Old description',
      };
      const currentState: PluginState = {
        name: 'cms',
        enabled: true,
        active: false,
        priority: 10,
        version: '1.1.0',
        description: 'New description',
      };
      const changedFields = ['enabled', 'version', 'description'];

      mockBroadcast.mockReturnValue(3);

      const result = service.emitPluginUpdated(
        pluginName,
        previousState,
        currentState,
        changedFields,
      );

      expect(result).toBe(3);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.UPDATED,
            details: expect.objectContaining({
              previousState,
              currentState,
              changedFields,
            }),
          }),
        }),
      );
    });
  });

  describe('emitPluginDeleted', () => {
    it('should emit DELETED event', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: true,
        active: true,
        priority: 10,
        version: '1.0.0',
        description: 'CMS plugin',
      };

      mockBroadcast.mockReturnValue(2);

      const result = service.emitPluginDeleted(pluginName, previousState);

      expect(result).toBe(2);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.DELETED,
            details: expect.objectContaining({
              previousState,
            }),
          }),
        }),
      );
    });
  });

  describe('emitPluginEnabled', () => {
    it('should emit ENABLED event', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: false,
        active: false,
        priority: 10,
      };
      const currentState: PluginState = {
        name: 'cms',
        enabled: true,
        active: false,
        priority: 10,
      };

      mockBroadcast.mockReturnValue(8);

      const result = service.emitPluginEnabled(pluginName, previousState, currentState);

      expect(result).toBe(8);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.ENABLED,
            details: expect.objectContaining({
              previousState,
              currentState,
              changedFields: ['enabled'],
            }),
          }),
        }),
      );
    });
  });

  describe('emitPluginDisabled', () => {
    it('should emit DISABLED event', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: true,
        active: true,
        priority: 10,
      };
      const currentState: PluginState = {
        name: 'cms',
        enabled: false,
        active: false,
        priority: 10,
      };

      mockBroadcast.mockReturnValue(10);

      const result = service.emitPluginDisabled(pluginName, previousState, currentState);

      expect(result).toBe(10);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.DISABLED,
          }),
        }),
      );
    });
  });

  describe('emitPluginPublished', () => {
    it('should emit PUBLISHED event', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: true,
        active: false,
        priority: 10,
      };
      const currentState: PluginState = {
        name: 'cms',
        enabled: true,
        active: true,
        priority: 10,
      };

      mockBroadcast.mockReturnValue(15);

      const result = service.emitPluginPublished(pluginName, previousState, currentState);

      expect(result).toBe(15);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.PUBLISHED,
            details: expect.objectContaining({
              changedFields: ['active'],
            }),
          }),
        }),
      );
    });
  });

  describe('emitPluginUnpublished', () => {
    it('should emit UNPUBLISHED event', () => {
      const pluginName = 'cms';
      const previousState: PluginState = {
        name: 'cms',
        enabled: true,
        active: true,
        priority: 10,
      };
      const currentState: PluginState = {
        name: 'cms',
        enabled: true,
        active: false,
        priority: 10,
      };

      mockBroadcast.mockReturnValue(12);

      const result = service.emitPluginUnpublished(pluginName, previousState, currentState);

      expect(result).toBe(12);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: PluginEventType.UNPUBLISHED,
          }),
        }),
      );
    });
  });

  describe('emitCustomEvent', () => {
    it('should emit custom event type', () => {
      const pluginName = 'cms';
      const eventType = PluginEventType.UPDATED;
      const details: PluginEventDetails = {
        currentState: {
          name: 'cms',
          enabled: true,
          active: true,
          priority: 10,
        },
        metadata: { custom: 'data' },
      };

      mockBroadcast.mockReturnValue(5);

      const result = service.emitCustomEvent(pluginName, eventType, details);

      expect(result).toBe(5);
      expect(mockBroadcast).toHaveBeenCalledWith(
        pluginName,
        expect.objectContaining({
          data: expect.objectContaining({
            pluginName,
            eventType,
            details,
          }),
        }),
      );
    });
  });

  describe('getStats', () => {
    it('should delegate to gateway.getConnectionStats', () => {
      const mockStats = {
        connectedClients: 10,
        totalSubscriptions: 25,
        activePlugins: 5,
      };

      const mockGetStats = jest.fn().mockReturnValue(mockStats);
      gateway.getConnectionStats = mockGetStats;

      const result = service.getStats();

      expect(result).toEqual(mockStats);
      expect(mockGetStats).toHaveBeenCalled();
    });
  });
});
