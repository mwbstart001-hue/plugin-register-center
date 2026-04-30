import { Test, TestingModule } from '@nestjs/testing';
import { PluginService } from './plugin.service';
import { PluginSyncService } from './services/plugin-sync.service';
import { PluginCrudService } from './services/plugin-crud.service';
import { PluginHotReloadService } from './services/plugin-hot-reload.service';
import { PluginFileWatcher } from './services/plugin-file-watcher.service';
import { PluginBatchService } from './services/plugin-batch.service';
import { PluginRegistryModule } from './plugin-registry.module';
import {
  PluginLoadStatus,
  AllPluginsLoadStatus,
  BatchOperationType,
  BatchOperationResult,
  PluginConfig,
  PluginReloadResult,
} from './plugin.types';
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

const mockHotReloadService = {
  loadPlugin: jest.fn(),
  unloadPlugin: jest.fn(),
  reloadPlugin: jest.fn(),
  reloadAllPlugins: jest.fn(),
  getPluginLoadStatus: jest.fn(),
  getAllPluginsLoadStatus: jest.fn(),
};

const mockFileWatcher = {
  startWatching: jest.fn(),
  stopWatching: jest.fn(),
  isWatching: jest.fn(),
};

const mockBatchService = {
  batchEnable: jest.fn(),
  batchDisable: jest.fn(),
  batchUnpublish: jest.fn(),
  batchReload: jest.fn(),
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
        {
          provide: PluginHotReloadService,
          useValue: mockHotReloadService,
        },
        {
          provide: PluginFileWatcher,
          useValue: mockFileWatcher,
        },
        {
          provide: PluginBatchService,
          useValue: mockBatchService,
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

  describe('hot reload operations', () => {
    it('loadPlugin should delegate to hotReloadService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" loaded successfully`,
        status: PluginLoadStatus.LOADED,
        loadedAt: new Date(),
      };
      mockHotReloadService.loadPlugin.mockResolvedValue(mockResult);

      const result = await service.loadPlugin(pluginName);

      expect(mockHotReloadService.loadPlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('unloadPlugin should delegate to hotReloadService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" unloaded successfully`,
        status: PluginLoadStatus.NOT_LOADED,
        unloadedAt: new Date(),
      };
      mockHotReloadService.unloadPlugin.mockResolvedValue(mockResult);

      const result = await service.unloadPlugin(pluginName);

      expect(mockHotReloadService.unloadPlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('reloadPlugin should delegate to hotReloadService', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" reloaded successfully`,
        status: PluginLoadStatus.LOADED,
      };
      mockHotReloadService.reloadPlugin.mockResolvedValue(mockResult);

      const result = await service.reloadPlugin(pluginName);

      expect(mockHotReloadService.reloadPlugin).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockResult);
    });

    it('reloadAllPlugins should delegate to hotReloadService', async () => {
      const mockResults = [
        {
          success: true,
          pluginName: 'cms',
          message: 'Plugin "cms" reloaded successfully',
          status: PluginLoadStatus.LOADED,
        },
        {
          success: true,
          pluginName: 'analytics',
          message: 'Plugin "analytics" reloaded successfully',
          status: PluginLoadStatus.LOADED,
        },
      ];
      mockHotReloadService.reloadAllPlugins.mockResolvedValue(mockResults);

      const result = await service.reloadAllPlugins();

      expect(mockHotReloadService.reloadAllPlugins).toHaveBeenCalled();
      expect(result).toEqual(mockResults);
    });

    it('getPluginLoadStatus should delegate to hotReloadService', () => {
      const pluginName = 'cms';
      const mockStatus = {
        pluginName,
        status: PluginLoadStatus.LOADED,
        loadedAt: new Date(),
        loadCount: 1,
        unloadCount: 0,
      };
      mockHotReloadService.getPluginLoadStatus.mockReturnValue(mockStatus);

      const result = service.getPluginLoadStatus(pluginName);

      expect(mockHotReloadService.getPluginLoadStatus).toHaveBeenCalledWith(pluginName);
      expect(result).toEqual(mockStatus);
    });

    it('getAllPluginsLoadStatus should delegate to hotReloadService', () => {
      const mockStatus: AllPluginsLoadStatus = {
        total: 3,
        loaded: 2,
        loading: 0,
        unloading: 0,
        notLoaded: 1,
        error: 0,
        plugins: [
          {
            pluginName: 'cms',
            status: PluginLoadStatus.LOADED,
            loadCount: 1,
            unloadCount: 0,
          },
          {
            pluginName: 'analytics',
            status: PluginLoadStatus.LOADED,
            loadCount: 1,
            unloadCount: 0,
          },
          {
            pluginName: 'member',
            status: PluginLoadStatus.NOT_LOADED,
            loadCount: 0,
            unloadCount: 0,
          },
        ],
      };
      mockHotReloadService.getAllPluginsLoadStatus.mockReturnValue(mockStatus);

      const result = service.getAllPluginsLoadStatus();

      expect(mockHotReloadService.getAllPluginsLoadStatus).toHaveBeenCalled();
      expect(result).toEqual(mockStatus);
    });

    it('startFileWatcher should delegate to fileWatcher', () => {
      service.startFileWatcher();
      expect(mockFileWatcher.startWatching).toHaveBeenCalled();
    });

    it('stopFileWatcher should delegate to fileWatcher', () => {
      service.stopFileWatcher();
      expect(mockFileWatcher.stopWatching).toHaveBeenCalled();
    });

    it('isFileWatcherRunning should delegate to fileWatcher', () => {
      mockFileWatcher.isWatching.mockReturnValue(true);
      const result = service.isFileWatcherRunning();
      expect(mockFileWatcher.isWatching).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });

  describe('hot reload boundary scenarios', () => {
    it('loadPlugin should handle already loaded plugin', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" is already loaded`,
        status: PluginLoadStatus.LOADED,
      };
      mockHotReloadService.loadPlugin.mockResolvedValue(mockResult);

      const result = await service.loadPlugin(pluginName);

      expect(result.success).toBe(true);
      expect(result.status).toBe(PluginLoadStatus.LOADED);
    });

    it('loadPlugin should handle disabled plugin', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" is disabled`,
        status: PluginLoadStatus.ERROR,
        error: 'PLUGIN_DISABLED',
      };
      mockHotReloadService.loadPlugin.mockResolvedValue(mockResult);

      const result = await service.loadPlugin(pluginName);

      expect(result.success).toBe(false);
      expect(result.error).toBe('PLUGIN_DISABLED');
    });

    it('unloadPlugin should handle not loaded plugin', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: true,
        pluginName,
        message: `Plugin "${pluginName}" is not loaded`,
        status: PluginLoadStatus.NOT_LOADED,
      };
      mockHotReloadService.unloadPlugin.mockResolvedValue(mockResult);

      const result = await service.unloadPlugin(pluginName);

      expect(result.success).toBe(true);
      expect(result.status).toBe(PluginLoadStatus.NOT_LOADED);
    });

    it('unloadPlugin should handle plugin with dependents', async () => {
      const pluginName = 'test-plugin';
      const mockResult = {
        success: false,
        pluginName,
        message: `Cannot unload plugin "${pluginName}": it is depended on by dependent-plugin`,
        status: PluginLoadStatus.LOADED,
        error: 'PLUGIN_HAS_DEPENDENTS',
      };
      mockHotReloadService.unloadPlugin.mockResolvedValue(mockResult);

      const result = await service.unloadPlugin(pluginName);

      expect(result.success).toBe(false);
      expect(result.error).toBe('PLUGIN_HAS_DEPENDENTS');
    });

    it('reloadPlugin should handle non-existent plugin', async () => {
      const pluginName = 'non-existent-plugin';
      const mockResult = {
        success: false,
        pluginName,
        message: `Plugin "${pluginName}" not found`,
        status: PluginLoadStatus.ERROR,
        error: 'PLUGIN_NOT_FOUND',
      };
      mockHotReloadService.reloadPlugin.mockResolvedValue(mockResult);

      const result = await service.reloadPlugin(pluginName);

      expect(result.success).toBe(false);
      expect(result.error).toBe('PLUGIN_NOT_FOUND');
    });

    it('getPluginLoadStatus should return undefined for non-existent plugin', () => {
      const pluginName = 'non-existent-plugin';
      mockHotReloadService.getPluginLoadStatus.mockReturnValue(undefined);

      const result = service.getPluginLoadStatus(pluginName);

      expect(result).toBeUndefined();
    });

    it('reloadAllPlugins should handle partial failures', async () => {
      const mockResults = [
        {
          success: true,
          pluginName: 'cms',
          message: 'Plugin "cms" reloaded successfully',
          status: PluginLoadStatus.LOADED,
        },
        {
          success: false,
          pluginName: 'member',
          message: 'Plugin "member" is disabled',
          status: PluginLoadStatus.ERROR,
          error: 'PLUGIN_DISABLED',
        },
      ];
      mockHotReloadService.reloadAllPlugins.mockResolvedValue(mockResults);

      const results = await service.reloadAllPlugins();

      const successCount = results.filter(r => r.success).length;
      const errorCount = results.filter(r => !r.success).length;

      expect(successCount).toBe(1);
      expect(errorCount).toBe(1);
    });
  });

  describe('batch operations', () => {
    it('batchEnable should delegate to batchService', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockResult: BatchOperationResult<PluginConfig> = {
        operation: BatchOperationType.ENABLE,
        total: 2,
        successCount: 2,
        failedCount: 0,
        success: true,
        results: pluginNames.map(name => ({
          pluginName: name,
          success: true,
          data: { name, enabled: true, priority: 1, dependencies: [] },
        })),
        successfulPlugins: pluginNames,
        failedPlugins: [],
      };
      mockBatchService.batchEnable.mockResolvedValue(mockResult);

      const result = await service.batchEnable(pluginNames);

      expect(mockBatchService.batchEnable).toHaveBeenCalledWith(pluginNames);
      expect(result).toEqual(mockResult);
    });

    it('batchDisable should delegate to batchService', async () => {
      const pluginNames = ['cms', 'member'];
      const mockResult: BatchOperationResult<PluginConfig> = {
        operation: BatchOperationType.DISABLE,
        total: 2,
        successCount: 2,
        failedCount: 0,
        success: true,
        results: [],
        successfulPlugins: pluginNames,
        failedPlugins: [],
      };
      mockBatchService.batchDisable.mockResolvedValue(mockResult);

      const result = await service.batchDisable(pluginNames);

      expect(mockBatchService.batchDisable).toHaveBeenCalledWith(pluginNames);
      expect(result).toEqual(mockResult);
    });

    it('batchUnpublish should delegate to batchService', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockResult: BatchOperationResult<PluginConfig> = {
        operation: BatchOperationType.UNPUBLISH,
        total: 2,
        successCount: 2,
        failedCount: 0,
        success: true,
        results: [],
        successfulPlugins: pluginNames,
        failedPlugins: [],
      };
      mockBatchService.batchUnpublish.mockResolvedValue(mockResult);

      const result = await service.batchUnpublish(pluginNames);

      expect(mockBatchService.batchUnpublish).toHaveBeenCalledWith(pluginNames);
      expect(result).toEqual(mockResult);
    });

    it('batchReload should delegate to batchService', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockResult: BatchOperationResult<PluginReloadResult> = {
        operation: BatchOperationType.RELOAD,
        total: 2,
        successCount: 2,
        failedCount: 0,
        success: true,
        results: [],
        successfulPlugins: pluginNames,
        failedPlugins: [],
      };
      mockBatchService.batchReload.mockResolvedValue(mockResult);

      const result = await service.batchReload(pluginNames);

      expect(mockBatchService.batchReload).toHaveBeenCalledWith(pluginNames);
      expect(result).toEqual(mockResult);
    });

    it('batchEnable should handle partial success', async () => {
      const pluginNames = ['cms', 'non-existent', 'analytics'];
      const mockResult: BatchOperationResult<PluginConfig> = {
        operation: BatchOperationType.ENABLE,
        total: 3,
        successCount: 2,
        failedCount: 1,
        success: false,
        results: [
          { pluginName: 'cms', success: true },
          { pluginName: 'non-existent', success: false, error: 'Plugin not found' },
          { pluginName: 'analytics', success: true },
        ],
        successfulPlugins: ['cms', 'analytics'],
        failedPlugins: ['non-existent'],
      };
      mockBatchService.batchEnable.mockResolvedValue(mockResult);

      const result = await service.batchEnable(pluginNames);

      expect(result.total).toBe(3);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(1);
      expect(result.success).toBe(false);
      expect(result.successfulPlugins).toEqual(['cms', 'analytics']);
      expect(result.failedPlugins).toEqual(['non-existent']);
    });
  });
});
