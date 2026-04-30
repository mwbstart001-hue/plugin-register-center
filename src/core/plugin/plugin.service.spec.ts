import { Test, TestingModule } from '@nestjs/testing';
import { PluginService } from './plugin.service';
import { PluginSyncService } from './services/plugin-sync.service';
import { PluginCrudService } from './services/plugin-crud.service';
import { PluginRegistryModule } from './plugin-registry.module';
import {
  pluginsConfig,
  isPluginEnabled,
  getPluginConfig,
  getEnabledPlugins,
  getAllPluginsConfig,
} from '../../plugins.config';

const mockSyncService = {
  syncPluginsFromConfig: jest.fn().mockResolvedValue(undefined),
};

const mockCrudService = {
  isPluginEnabled: jest.fn(),
  isPluginActive: jest.fn(),
  getPluginConfig: jest.fn(),
  getEnabledPlugins: jest.fn(),
  getActivePlugins: jest.fn(),
  getAllPluginsConfig: jest.fn(),
  getPluginStatus: jest.fn(),
  getAllPluginsStatus: jest.fn(),
  createPlugin: jest.fn(),
  updatePlugin: jest.fn(),
  deletePlugin: jest.fn(),
  enablePlugin: jest.fn(),
  disablePlugin: jest.fn(),
  publishPlugin: jest.fn(),
  unpublishPlugin: jest.fn(),
  getConnectionStats: jest.fn(),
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
          provide: PluginSyncService,
          useValue: mockSyncService,
        },
        {
          provide: PluginCrudService,
          useValue: mockCrudService,
        },
      ],
    }).compile();

    service = module.get<PluginService>(PluginService);
    jest.clearAllMocks();
  });

  describe('onModuleInit', () => {
    it('should call getEnabledPlugins and syncPluginsFromConfig on initialization', async () => {
      const mockEnabledPlugins = ['cms', 'analytics'];
      mockCrudService.getEnabledPlugins.mockReturnValue(mockEnabledPlugins);

      await service.onModuleInit();

      expect(mockCrudService.getEnabledPlugins).toHaveBeenCalled();
      expect(mockSyncService.syncPluginsFromConfig).toHaveBeenCalled();
    });
  });

  describe('isPluginEnabled', () => {
    it('should delegate to crudService.isPluginEnabled', () => {
      const pluginName = 'cms';
      mockCrudService.isPluginEnabled.mockReturnValue(true);

      const result = service.isPluginEnabled(pluginName);

      expect(mockCrudService.isPluginEnabled).toHaveBeenCalledWith(pluginName);
      expect(result).toBe(true);
    });
  });

  describe('isPluginActive', () => {
    it('should delegate to crudService.isPluginActive', () => {
      const pluginName = 'cms';
      mockCrudService.isPluginActive.mockReturnValue(true);

      const result = service.isPluginActive(pluginName);

      expect(mockCrudService.isPluginActive).toHaveBeenCalledWith(pluginName);
      expect(result).toBe(true);
    });
  });

  describe('getPluginConfig', () => {
    it('should delegate to crudService.getPluginConfig', () => {
      const pluginName = 'cms';
      const mockConfig = {
        name: 'cms',
        enabled: true,
        priority: 10,
        dependencies: [],
      };
      mockCrudService.getPluginConfig.mockReturnValue(mockConfig);

      const result = service.getPluginConfig(pluginName);

      expect(mockCrudService.getPluginConfig).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockConfig);
    });
  });

  describe('getEnabledPlugins', () => {
    it('should delegate to crudService.getEnabledPlugins', () => {
      const mockEnabled = ['analytics', 'cms'];
      mockCrudService.getEnabledPlugins.mockReturnValue(mockEnabled);

      const result = service.getEnabledPlugins();

      expect(mockCrudService.getEnabledPlugins).toHaveBeenCalled();
      expect(result).toEqual(mockEnabled);
    });
  });

  describe('getActivePlugins', () => {
    it('should delegate to crudService.getActivePlugins', () => {
      const mockActive = ['cms', 'analytics'];
      mockCrudService.getActivePlugins.mockReturnValue(mockActive);

      const result = service.getActivePlugins();

      expect(mockCrudService.getActivePlugins).toHaveBeenCalled();
      expect(result).toEqual(mockActive);
    });
  });

  describe('getAllPluginsConfig', () => {
    it('should delegate to crudService.getAllPluginsConfig', () => {
      const mockAllConfig = {
        cms: { name: 'cms', enabled: true },
        member: { name: 'member', enabled: false },
      };
      mockCrudService.getAllPluginsConfig.mockReturnValue(mockAllConfig);

      const result = service.getAllPluginsConfig();

      expect(mockCrudService.getAllPluginsConfig).toHaveBeenCalled();
      expect(result).toEqual(mockAllConfig);
    });
  });

  describe('getPluginStatus', () => {
    it('should delegate to crudService.getPluginStatus', async () => {
      const pluginName = 'cms';
      const mockStatus = {
        name: pluginName,
        enabled: true,
        active: true,
        config: { name: 'cms', enabled: true, priority: 10, dependencies: [], metadata: {} },
        metadata: { name: 'cms', priority: 10, enabled: true },
        latestVersion: '1.0.0',
      };
      mockCrudService.getPluginStatus.mockResolvedValue(mockStatus);

      const result = await service.getPluginStatus(pluginName);

      expect(mockCrudService.getPluginStatus).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockStatus);
    });
  });

  describe('getAllPluginsStatus', () => {
    it('should delegate to crudService.getAllPluginsStatus', async () => {
      const mockStatuses = [
        { name: 'cms', enabled: true, active: true },
        { name: 'member', enabled: false, active: false },
      ];
      mockCrudService.getAllPluginsStatus.mockResolvedValue(mockStatuses);

      const result = await service.getAllPluginsStatus();

      expect(mockCrudService.getAllPluginsStatus).toHaveBeenCalled();
      expect(result).toEqual(mockStatuses);
    });
  });

  describe('getConnectionStats', () => {
    it('should delegate to crudService.getConnectionStats', () => {
      const mockStats = {
        connectedClients: 0,
        totalSubscriptions: 0,
        activePlugins: 0,
      };
      mockCrudService.getConnectionStats.mockReturnValue(mockStats);

      const result = service.getConnectionStats();

      expect(mockCrudService.getConnectionStats).toHaveBeenCalled();
      expect(result).toEqual(mockStats);
    });
  });

  describe('CRUD operations', () => {
    it('createPlugin should delegate to crudService', async () => {
      const mockConfig = {
        name: 'test-plugin',
        enabled: true,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.createPlugin.mockResolvedValue(mockConfig);

      const result = await service.createPlugin(mockConfig);

      expect(mockCrudService.createPlugin).toHaveBeenCalledWith(mockConfig);
      expect(result).toEqual(mockConfig);
    });

    it('updatePlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      const updates = { enabled: false };
      const mockResult = {
        name: pluginName,
        enabled: false,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.updatePlugin.mockResolvedValue(mockResult);

      const result = await service.updatePlugin(pluginName, updates, 'user-1');

      expect(mockCrudService.updatePlugin).toHaveBeenCalledWith(pluginName, updates, 'user-1');
      expect(result).toEqual(mockResult);
    });

    it('deletePlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      mockCrudService.deletePlugin.mockResolvedValue(undefined);

      await service.deletePlugin(pluginName);

      expect(mockCrudService.deletePlugin).toHaveBeenCalledWith(pluginName);
    });

    it('enablePlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        name: pluginName,
        enabled: true,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.enablePlugin.mockResolvedValue(mockResult);

      const result = await service.enablePlugin(pluginName);

      expect(mockCrudService.enablePlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('disablePlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        name: pluginName,
        enabled: false,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.disablePlugin.mockResolvedValue(mockResult);

      const result = await service.disablePlugin(pluginName);

      expect(mockCrudService.disablePlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('publishPlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        name: pluginName,
        enabled: true,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.publishPlugin.mockResolvedValue(mockResult);

      const result = await service.publishPlugin(pluginName);

      expect(mockCrudService.publishPlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('unpublishPlugin should delegate to crudService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        name: pluginName,
        enabled: true,
        priority: 1,
        dependencies: [],
        metadata: {},
      };
      mockCrudService.unpublishPlugin.mockResolvedValue(mockResult);

      const result = await service.unpublishPlugin(pluginName);

      expect(mockCrudService.unpublishPlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });
  });
});
