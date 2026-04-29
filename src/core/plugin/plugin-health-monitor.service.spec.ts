import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PluginHealthMonitorService } from './plugin-health-monitor.service';
import {
  HealthStatus,
  PluginHealthCheck,
  DegradationStrategy,
} from './plugin.types';
import {
  getEnabledPlugins,
  getPluginConfig,
  setPluginEnabled,
  pluginsConfig,
} from '../../plugins.config';
import { PluginRegistryModule } from './plugin-registry.module';

const mockConfigService = {
  get: jest.fn().mockImplementation((key: string, defaultValue: any) => {
    switch (key) {
      case 'HEALTH_CHECK_INTERVAL':
        return 30000;
      case 'DEGRADATION_STRATEGY':
        return DegradationStrategy.ALERT_ONLY;
      case 'ALERT_THRESHOLD':
        return 3;
      case 'DEGRADED_THRESHOLD':
        return 5;
      case 'DISABLE_THRESHOLD':
        return 10;
      case 'HEALTH_CHECK_TIMEOUT':
        return 5000;
      default:
        return defaultValue;
    }
  }),
};

const mockEventEmitter = {
  emit: jest.fn().mockReturnValue(true),
};

class MockHealthyPlugin implements PluginHealthCheck {
  async check(): Promise<HealthStatus> {
    return {
      healthy: true,
      message: 'Plugin is healthy',
      metrics: { responseTime: 50 },
    };
  }
}

class MockUnhealthyPlugin implements PluginHealthCheck {
  async check(): Promise<HealthStatus> {
    return {
      healthy: false,
      message: 'Plugin is unhealthy',
      metrics: { responseTime: 1000, errorRate: 0.5 },
    };
  }
}

class MockThrowingPlugin implements PluginHealthCheck {
  async check(): Promise<HealthStatus> {
    throw new Error('Health check failed with error');
  }
}

jest.mock('../../plugins.config', () => {
  const initialConfig = {
    cms: {
      name: 'cms',
      enabled: true,
      priority: 10,
      dependencies: [],
      metadata: { version: '1.0.0' },
    },
    member: {
      name: 'member',
      enabled: true,
      priority: 20,
      dependencies: [],
      metadata: { version: '1.0.0' },
    },
  };

  return {
    pluginsConfig: { ...initialConfig },
    getEnabledPlugins: jest.fn().mockReturnValue(['cms', 'member']),
    getPluginConfig: jest.fn().mockImplementation((name: string) => {
      return initialConfig[name as keyof typeof initialConfig];
    }),
    setPluginEnabled: jest.fn(),
    getAllPluginsConfig: jest.fn().mockReturnValue(initialConfig),
  };
});

jest.mock('./plugin-registry.module', () => ({
  PluginRegistryModule: {
    isPluginActive: jest.fn().mockReturnValue(true),
    getActivePlugins: jest.fn().mockReturnValue(['cms', 'member']),
    getPluginMetadata: jest.fn(),
    forRoot: jest.fn(),
  },
}));

describe('PluginHealthMonitorService', () => {
  let service: PluginHealthMonitorService;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginHealthMonitorService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<PluginHealthMonitorService>(PluginHealthMonitorService);
  });

  afterEach(() => {
    service.stopMonitoring();
    jest.useRealTimers();
  });

  describe('startMonitoring and stopMonitoring', () => {
    it('should start monitoring without errors', () => {
      expect(() => service.startMonitoring()).not.toThrow();
    });

    it('should not throw warning when starting twice', () => {
      const loggerSpy = jest.spyOn(service['logger'], 'warn');
      service.startMonitoring();
      service.startMonitoring();
      expect(loggerSpy).toHaveBeenCalledWith('Health monitor is already running');
    });

    it('should stop monitoring without errors', () => {
      service.startMonitoring();
      expect(() => service.stopMonitoring()).not.toThrow();
    });
  });

  describe('registerPlugin and unregisterPlugin', () => {
    it('should register a plugin for health check', () => {
      const plugin = new MockHealthyPlugin();
      const loggerSpy = jest.spyOn(service['logger'], 'log');
      
      service.registerPlugin('test-plugin', plugin);
      
      expect(loggerSpy).toHaveBeenCalledWith(
        'Registered plugin for health check: test-plugin',
      );
    });

    it('should unregister a plugin from health check', () => {
      const plugin = new MockHealthyPlugin();
      service.registerPlugin('test-plugin', plugin);
      const loggerSpy = jest.spyOn(service['logger'], 'log');
      
      service.unregisterPlugin('test-plugin');
      
      expect(loggerSpy).toHaveBeenCalledWith(
        'Unregistered plugin from health check: test-plugin',
      );
    });
  });

  describe('checkPluginHealth - normal scenarios', () => {
    it('should return healthy status for plugin with healthy check', async () => {
      const plugin = new MockHealthyPlugin();
      service.registerPlugin('healthy-plugin', plugin);

      const status = await service.checkPluginHealth('healthy-plugin');

      expect(status.healthy).toBe(true);
      expect(status.message).toBe('Plugin is healthy');
      expect(status.metrics?.responseTime).toBeDefined();
    });

    it('should return healthy status for plugin without health check interface', async () => {
      const status = await service.checkPluginHealth('unknown-plugin');

      expect(status.healthy).toBe(true);
      expect(status.message).toBe('Plugin does not implement health check interface');
    });

    it('should return unhealthy status for plugin with failing check', async () => {
      const plugin = new MockUnhealthyPlugin();
      service.registerPlugin('unhealthy-plugin', plugin);

      const status = await service.checkPluginHealth('unhealthy-plugin');

      expect(status.healthy).toBe(false);
      expect(status.message).toBe('Plugin is unhealthy');
    });

    it('should return unhealthy status when check throws error', async () => {
      const plugin = new MockThrowingPlugin();
      service.registerPlugin('throwing-plugin', plugin);

      const status = await service.checkPluginHealth('throwing-plugin');

      expect(status.healthy).toBe(false);
      expect(status.message).toBe('Health check failed with error');
    });
  });

  describe('degradation strategy - alert threshold', () => {
    it('should emit alert event after 3 consecutive failures', async () => {
      const plugin = new MockUnhealthyPlugin();
      service.registerPlugin('failing-plugin', plugin);

      for (let i = 0; i < 2; i++) {
        await service.checkPluginHealth('failing-plugin');
      }
      
      const emitSpy = jest.spyOn(mockEventEmitter, 'emit');
      
      await service.checkPluginHealth('failing-plugin');

      const record = service.getHealthRecord('failing-plugin');
      expect(record?.consecutiveFailures).toBe(3);
      expect(emitSpy).toHaveBeenCalled();
    });
  });

  describe('degradation strategy - degraded threshold', () => {
    it('should mark plugin as degraded after 5 consecutive failures', async () => {
      const plugin = new MockUnhealthyPlugin();
      service.registerPlugin('degrading-plugin', plugin);

      for (let i = 0; i < 4; i++) {
        await service.checkPluginHealth('degrading-plugin');
      }
      
      let record = service.getHealthRecord('degrading-plugin');
      expect(record?.isDegraded).toBe(false);
      
      await service.checkPluginHealth('degrading-plugin');
      record = service.getHealthRecord('degrading-plugin');
      
      expect(record?.consecutiveFailures).toBe(5);
      expect(record?.isDegraded).toBe(true);
    });
  });

  describe('degradation strategy - auto disable', () => {
    it('should auto-disable plugin when strategy is AUTO_DISABLE and failures reach threshold', async () => {
      mockConfigService.get.mockImplementation((key: string) => {
        if (key === 'DEGRADATION_STRATEGY') {
          return DegradationStrategy.AUTO_DISABLE;
        }
        return mockConfigService.get(key, undefined);
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          PluginHealthMonitorService,
          {
            provide: ConfigService,
            useValue: mockConfigService,
          },
          {
            provide: EventEmitter2,
            useValue: mockEventEmitter,
          },
        ],
      }).compile();

      const autoDisableService = module.get<PluginHealthMonitorService>(PluginHealthMonitorService);
      const plugin = new MockUnhealthyPlugin();
      autoDisableService.registerPlugin('auto-disable-plugin', plugin);

      (getPluginConfig as jest.Mock).mockReturnValue({
        name: 'auto-disable-plugin',
        enabled: true,
        priority: 10,
      });

      for (let i = 0; i < 10; i++) {
        await autoDisableService.checkPluginHealth('auto-disable-plugin');
      }

      const record = autoDisableService.getHealthRecord('auto-disable-plugin');
      expect(record?.consecutiveFailures).toBe(10);
      expect(setPluginEnabled).toHaveBeenCalledWith('auto-disable-plugin', false);

      autoDisableService.stopMonitoring();
    });
  });

  describe('recovery scenario', () => {
    it('should reset failure count and emit recovery event when plugin becomes healthy', async () => {
      let isHealthy = false;
      class TogglePlugin implements PluginHealthCheck {
        async check(): Promise<HealthStatus> {
          return {
            healthy: isHealthy,
            message: isHealthy ? 'Healthy now' : 'Still unhealthy',
          };
        }
      }

      const plugin = new TogglePlugin();
      service.registerPlugin('toggle-plugin', plugin);

      for (let i = 0; i < 3; i++) {
        await service.checkPluginHealth('toggle-plugin');
      }

      let record = service.getHealthRecord('toggle-plugin');
      expect(record?.consecutiveFailures).toBe(3);

      isHealthy = true;
      const emitSpy = jest.spyOn(mockEventEmitter, 'emit');

      await service.checkPluginHealth('toggle-plugin');

      record = service.getHealthRecord('toggle-plugin');
      expect(record?.consecutiveFailures).toBe(0);
      expect(record?.isDegraded).toBe(false);
      expect(emitSpy).toHaveBeenCalled();
    });
  });

  describe('checkAllPlugins', () => {
    it('should check all enabled plugins', async () => {
      const healthyPlugin = new MockHealthyPlugin();
      const unhealthyPlugin = new MockUnhealthyPlugin();
      
      service.registerPlugin('cms', healthyPlugin);
      service.registerPlugin('member', unhealthyPlugin);

      await service.checkAllPlugins();

      const cmsRecord = service.getHealthRecord('cms');
      const memberRecord = service.getHealthRecord('member');

      expect(cmsRecord?.status.healthy).toBe(true);
      expect(memberRecord?.status.healthy).toBe(false);
    });
  });

  describe('getHealthRecord and getAllHealthRecords', () => {
    it('should return undefined for non-existent plugin', () => {
      const record = service.getHealthRecord('non-existent-plugin');
      expect(record).toBeUndefined();
    });

    it('should return health record for checked plugin', async () => {
      const plugin = new MockHealthyPlugin();
      service.registerPlugin('test-plugin', plugin);

      await service.checkPluginHealth('test-plugin');

      const record = service.getHealthRecord('test-plugin');
      expect(record).toBeDefined();
      expect(record?.pluginName).toBe('test-plugin');
    });

    it('should return all health records', async () => {
      const plugin1 = new MockHealthyPlugin();
      const plugin2 = new MockUnhealthyPlugin();
      
      service.registerPlugin('plugin1', plugin1);
      service.registerPlugin('plugin2', plugin2);

      await service.checkPluginHealth('plugin1');
      await service.checkPluginHealth('plugin2');

      const records = service.getAllHealthRecords();

      expect(records.size).toBe(2);
      expect(records.get('plugin1')?.status.healthy).toBe(true);
      expect(records.get('plugin2')?.status.healthy).toBe(false);
    });
  });

  describe('getPluginHealthStatus', () => {
    it('should return complete health status for plugin', async () => {
      const plugin = new MockHealthyPlugin();
      service.registerPlugin('cms', plugin);

      await service.checkPluginHealth('cms');

      const status = service.getPluginHealthStatus('cms');

      expect(status.pluginName).toBe('cms');
      expect(status.config).toBeDefined();
      expect(status.healthRecord).toBeDefined();
      expect(status.isActive).toBe(true);
    });
  });
});
