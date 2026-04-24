import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PluginService } from './plugin.service';
import { PluginVersionService } from './plugin-version.service';
import { PluginRegistryModule } from './plugin-registry.module';
import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
} from '../../plugins.config';
import { PluginEventEmitterService } from '../../modules/websocket/services/plugin-event-emitter.service';
import { Plugin, PluginVersion } from '../entities';

const mockEventEmitter = {
  emitPluginCreated: jest.fn().mockReturnValue(0),
  emitPluginUpdated: jest.fn().mockReturnValue(0),
  emitPluginDeleted: jest.fn().mockReturnValue(0),
  emitPluginEnabled: jest.fn().mockReturnValue(0),
  emitPluginDisabled: jest.fn().mockReturnValue(0),
  emitPluginPublished: jest.fn().mockReturnValue(0),
  emitPluginUnpublished: jest.fn().mockReturnValue(0),
  getStats: jest.fn().mockReturnValue({
    connectedClients: 0,
    totalSubscriptions: 0,
    activePlugins: 0,
  }),
};

const mockPluginRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockPluginVersionRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockDataSource = {
  createQueryRunner: jest.fn(),
};

const mockVersionService = {
  createInitialVersion: jest.fn(),
  publishVersion: jest.fn(),
  getLatestVersion: jest.fn(),
  getPreviousVersion: jest.fn(),
  rollbackVersion: jest.fn(),
  rollbackToVersion: jest.fn(),
};

jest.mock('../../plugins.config', () => {
  const mockPluginsConfig = {
    cms: {
      name: 'cms',
      enabled: true,
      priority: 10,
      dependencies: [],
      metadata: {
        version: '1.0.0',
        description: 'CMS Plugin',
        author: 'Test',
      },
    },
    member: {
      name: 'member',
      enabled: false,
      priority: 20,
      dependencies: [],
      metadata: {
        version: '1.0.0',
        description: 'Member Plugin',
        author: 'Test',
      },
    },
    analytics: {
      name: 'analytics',
      enabled: true,
      priority: 5,
      dependencies: [],
    },
  };
  return {
    pluginsConfig: mockPluginsConfig,
    isPluginEnabled: jest.fn(),
    getPluginConfig: jest.fn(),
    getEnabledPlugins: jest.fn(),
    getAllPluginsConfig: jest.fn().mockReturnValue(mockPluginsConfig),
    setPluginEnabled: jest.fn(),
    updatePluginConfig: jest.fn(),
    createPluginConfig: jest.fn(),
    deletePluginConfig: jest.fn(),
  };
});

jest.mock('./plugin-registry.module', () => ({
  PluginRegistryModule: {
    isPluginActive: jest.fn(),
    getActivePlugins: jest.fn(),
    getPluginMetadata: jest.fn(),
    forRoot: jest.fn(),
  },
}));

describe('PluginService', () => {
  let service: PluginService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginService,
        {
          provide: PluginEventEmitterService,
          useValue: mockEventEmitter,
        },
        {
          provide: PluginVersionService,
          useValue: mockVersionService,
        },
        {
          provide: getRepositoryToken(Plugin),
          useValue: mockPluginRepository,
        },
      ],
    }).compile();

    service = module.get<PluginService>(PluginService);
    jest.clearAllMocks();
  });

  describe('onModuleInit', () => {
    it('should call getEnabledPlugins on initialization', () => {
      const mockEnabledPlugins = ['cms', 'analytics'];
      (getEnabledPlugins as jest.Mock).mockReturnValue(mockEnabledPlugins);

      service.onModuleInit();

      expect(getEnabledPlugins).toHaveBeenCalled();
    });
  });

  describe('isPluginEnabled', () => {
    it('should return true when plugin is enabled', () => {
      const pluginName = 'cms';
      (isPluginEnabled as jest.Mock).mockReturnValue(true);

      const result = service.isPluginEnabled(pluginName);

      expect(isPluginEnabled).toHaveBeenCalledWith(pluginName);
      expect(result).toBe(true);
    });

    it('should return false when plugin is disabled', () => {
      const pluginName = 'member';
      (isPluginEnabled as jest.Mock).mockReturnValue(false);

      const result = service.isPluginEnabled(pluginName);

      expect(isPluginEnabled).toHaveBeenCalledWith(pluginName);
      expect(result).toBe(false);
    });

    it('should return false when plugin does not exist', () => {
      const pluginName = 'nonexistent';
      (isPluginEnabled as jest.Mock).mockReturnValue(false);

      const result = service.isPluginEnabled(pluginName);

      expect(result).toBe(false);
    });
  });

  describe('isPluginActive', () => {
    it('should return true when plugin is active in registry', () => {
      const pluginName = 'cms';
      (PluginRegistryModule.isPluginActive as jest.Mock).mockReturnValue(true);

      const result = service.isPluginActive(pluginName);

      expect(PluginRegistryModule.isPluginActive).toHaveBeenCalledWith(pluginName);
      expect(result).toBe(true);
    });

    it('should return false when plugin is not active', () => {
      const pluginName = 'member';
      (PluginRegistryModule.isPluginActive as jest.Mock).mockReturnValue(false);

      const result = service.isPluginActive(pluginName);

      expect(result).toBe(false);
    });
  });

  describe('getPluginConfig', () => {
    it('should return plugin config when exists', () => {
      const pluginName = 'cms';
      const mockConfig = {
        name: 'cms',
        enabled: true,
        priority: 10,
        dependencies: [],
      };
      (getPluginConfig as jest.Mock).mockReturnValue(mockConfig);

      const result = service.getPluginConfig(pluginName);

      expect(getPluginConfig).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockConfig);
    });

    it('should return undefined when plugin does not exist', () => {
      const pluginName = 'nonexistent';
      (getPluginConfig as jest.Mock).mockReturnValue(undefined);

      const result = service.getPluginConfig(pluginName);

      expect(result).toBeUndefined();
    });
  });

  describe('getEnabledPlugins', () => {
    it('should return list of enabled plugins sorted by priority', () => {
      const mockEnabled = ['analytics', 'cms'];
      (getEnabledPlugins as jest.Mock).mockReturnValue(mockEnabled);

      const result = service.getEnabledPlugins();

      expect(getEnabledPlugins).toHaveBeenCalled();
      expect(result).toEqual(mockEnabled);
    });

    it('should return empty array when no plugins are enabled', () => {
      (getEnabledPlugins as jest.Mock).mockReturnValue([]);

      const result = service.getEnabledPlugins();

      expect(result).toEqual([]);
    });
  });

  describe('getActivePlugins', () => {
    it('should return list of active plugins from registry', () => {
      const mockActive = ['cms', 'analytics'];
      (PluginRegistryModule.getActivePlugins as jest.Mock).mockReturnValue(mockActive);

      const result = service.getActivePlugins();

      expect(PluginRegistryModule.getActivePlugins).toHaveBeenCalled();
      expect(result).toEqual(mockActive);
    });

    it('should return empty array when no plugins are active', () => {
      (PluginRegistryModule.getActivePlugins as jest.Mock).mockReturnValue([]);

      const result = service.getActivePlugins();

      expect(result).toEqual([]);
    });
  });

  describe('getAllPluginsConfig', () => {
    it('should return all plugins configuration', () => {
      const mockAllConfig = {
        cms: { name: 'cms', enabled: true },
        member: { name: 'member', enabled: false },
      };
      (getAllPluginsConfig as jest.Mock).mockReturnValue(mockAllConfig);

      const result = service.getAllPluginsConfig();

      expect(getAllPluginsConfig).toHaveBeenCalled();
      expect(result).toEqual(mockAllConfig);
    });
  });

  describe('getPluginStatus', () => {
    it('should return complete status for existing plugin', async () => {
      const pluginName = 'cms';
      const mockConfig = {
        name: 'cms',
        enabled: true,
        priority: 10,
        metadata: { version: '1.0.0', description: 'CMS Plugin' },
      };
      const mockMetadata = {
        name: 'cms',
        priority: 10,
        enabled: true,
      };

      (isPluginEnabled as jest.Mock).mockReturnValue(true);
      (getPluginConfig as jest.Mock).mockReturnValue(mockConfig);
      (PluginRegistryModule.isPluginActive as jest.Mock).mockReturnValue(true);
      (PluginRegistryModule.getPluginMetadata as jest.Mock).mockReturnValue(mockMetadata);

      const result = await service.getPluginStatus(pluginName);

      expect(result).toEqual({
        name: pluginName,
        enabled: true,
        active: true,
        config: mockConfig,
        metadata: mockMetadata,
        latestVersion: undefined,
      });
    });

    it('should return status with active: false when plugin is not active', async () => {
      const pluginName = 'member';
      const mockConfig = {
        name: 'member',
        enabled: false,
        priority: 20,
      };

      (isPluginEnabled as jest.Mock).mockReturnValue(false);
      (getPluginConfig as jest.Mock).mockReturnValue(mockConfig);
      (PluginRegistryModule.isPluginActive as jest.Mock).mockReturnValue(false);
      (PluginRegistryModule.getPluginMetadata as jest.Mock).mockReturnValue(undefined);

      const result = await service.getPluginStatus(pluginName);

      expect(result.enabled).toBe(false);
      expect(result.active).toBe(false);
    });
  });

  describe('getAllPluginsStatus', () => {
    it('should return status for all configured plugins', async () => {
      const mockPluginsConfig = {
        cms: { name: 'cms', enabled: true },
        member: { name: 'member', enabled: false },
      };

      (getPluginConfig as jest.Mock).mockImplementation((name) =>
        mockPluginsConfig[name as keyof typeof mockPluginsConfig],
      );
      (isPluginEnabled as jest.Mock).mockImplementation((name) =>
        name === 'cms',
      );
      (PluginRegistryModule.isPluginActive as jest.Mock).mockImplementation((name) =>
        name === 'cms',
      );

      const statuses = await service.getAllPluginsStatus();

      expect(Array.isArray(statuses)).toBe(true);
    });
  });

  describe('getConnectionStats', () => {
    it('should delegate to eventEmitter.getStats', () => {
      const mockStats = {
        connectedClients: 10,
        totalSubscriptions: 25,
        activePlugins: 5,
      };
      mockEventEmitter.getStats.mockReturnValue(mockStats);

      const result = service.getConnectionStats();

      expect(mockEventEmitter.getStats).toHaveBeenCalled();
      expect(result).toEqual(mockStats);
    });
  });
});
