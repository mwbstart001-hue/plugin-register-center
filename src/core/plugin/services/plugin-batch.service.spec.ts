import { Test, TestingModule } from '@nestjs/testing';
import { PluginBatchService, MAX_BATCH_SIZE, BatchValidationError } from './plugin-batch.service';
import { PluginService } from '../plugin.service';
import { PluginSyncService } from './plugin-sync.service';
import { PluginCrudService } from './plugin-crud.service';
import { PluginHotReloadService } from './plugin-hot-reload.service';
import { PluginFileWatcher } from './plugin-file-watcher.service';
import {
  PluginConfig,
  PluginReloadResult,
  BatchOperationType,
  BatchOperationResult,
  SingleOperationResult,
} from '../plugin.types';

const mockPluginService = {
  enablePlugin: jest.fn(),
  disablePlugin: jest.fn(),
  unpublishPlugin: jest.fn(),
  reloadPlugin: jest.fn(),
};

const mockSyncService = {};
const mockCrudService = {};
const mockHotReloadService = {};
const mockFileWatcher = {};

describe('PluginBatchService', () => {
  let service: PluginBatchService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginBatchService,
        {
          provide: PluginService,
          useValue: mockPluginService,
        },
      ],
    }).compile();

    service = module.get<PluginBatchService>(PluginBatchService);
    jest.clearAllMocks();
  });

  describe('validatePluginNames', () => {
    it('should return null for valid plugin names', () => {
      const result = service.validatePluginNames(['cms', 'analytics', 'member']);
      expect(result).toBeNull();
    });

    it('should return error for non-array input', () => {
      const result = service.validatePluginNames(undefined as any);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('INVALID_INPUT');
    });

    it('should return error for empty array', () => {
      const result = service.validatePluginNames([]);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('EMPTY_PLUGIN_LIST');
    });

    it('should return error for array exceeding max batch size', () => {
      const largeArray = Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, i) => `plugin-${i}`);
      const result = service.validatePluginNames(largeArray);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('BATCH_SIZE_EXCEEDED');
    });

    it('should return error for duplicate plugin names', () => {
      const result = service.validatePluginNames(['cms', 'analytics', 'cms']);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('DUPLICATE_PLUGINS');
    });

    it('should return error for empty string plugin names', () => {
      const result = service.validatePluginNames(['cms', '', 'analytics']);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('INVALID_PLUGIN_NAME');
    });

    it('should return error for whitespace-only plugin names', () => {
      const result = service.validatePluginNames(['cms', '   ', 'analytics']);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('INVALID_PLUGIN_NAME');
    });

    it('should return error for non-string plugin names', () => {
      const result = service.validatePluginNames(['cms', 123 as any, 'analytics']);
      expect(result).not.toBeNull();
      expect(result?.error).toBe('INVALID_PLUGIN_NAME');
    });

    it('should accept exactly MAX_BATCH_SIZE plugins', () => {
      const largeArray = Array.from({ length: MAX_BATCH_SIZE }, (_, i) => `plugin-${i}`);
      const result = service.validatePluginNames(largeArray);
      expect(result).toBeNull();
    });
  });

  describe('batchEnable', () => {
    it('should enable all plugins successfully', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockConfigs: PluginConfig[] = pluginNames.map(name => ({
        name,
        enabled: true,
        priority: 1,
        dependencies: [],
      }));

      mockPluginService.enablePlugin
        .mockResolvedValueOnce(mockConfigs[0])
        .mockResolvedValueOnce(mockConfigs[1]);

      const result = await service.batchEnable(pluginNames);

      expect(result.operation).toBe(BatchOperationType.ENABLE);
      expect(result.total).toBe(2);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(0);
      expect(result.success).toBe(true);
      expect(result.successfulPlugins).toEqual(pluginNames);
      expect(result.failedPlugins).toEqual([]);
      expect(mockPluginService.enablePlugin).toHaveBeenCalledTimes(2);
    });

    it('should handle partial success', async () => {
      const pluginNames = ['cms', 'non-existent', 'analytics'];

      mockPluginService.enablePlugin
        .mockResolvedValueOnce({ name: 'cms', enabled: true, priority: 1, dependencies: [] } as PluginConfig)
        .mockRejectedValueOnce(new Error('Plugin not found'))
        .mockResolvedValueOnce({ name: 'analytics', enabled: true, priority: 1, dependencies: [] } as PluginConfig);

      const result = await service.batchEnable(pluginNames);

      expect(result.total).toBe(3);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(1);
      expect(result.success).toBe(false);
      expect(result.successfulPlugins).toEqual(['cms', 'analytics']);
      expect(result.failedPlugins).toEqual(['non-existent']);
    });

    it('should handle all failures', async () => {
      const pluginNames = ['plugin1', 'plugin2'];

      mockPluginService.enablePlugin
        .mockRejectedValueOnce(new Error('Error 1'))
        .mockRejectedValueOnce(new Error('Error 2'));

      const result = await service.batchEnable(pluginNames);

      expect(result.total).toBe(2);
      expect(result.successCount).toBe(0);
      expect(result.failedCount).toBe(2);
      expect(result.success).toBe(false);
      expect(result.successfulPlugins).toEqual([]);
      expect(result.failedPlugins).toEqual(['plugin1', 'plugin2']);
    });

    it('should throw error for invalid input', async () => {
      await expect(service.batchEnable([])).rejects.toThrow();
    });
  });

  describe('batchDisable', () => {
    it('should disable all plugins successfully', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockConfigs: PluginConfig[] = pluginNames.map(name => ({
        name,
        enabled: false,
        priority: 1,
        dependencies: [],
      }));

      mockPluginService.disablePlugin
        .mockResolvedValueOnce(mockConfigs[0])
        .mockResolvedValueOnce(mockConfigs[1]);

      const result = await service.batchDisable(pluginNames);

      expect(result.operation).toBe(BatchOperationType.DISABLE);
      expect(result.total).toBe(2);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(0);
      expect(result.success).toBe(true);
    });

    it('should handle partial success', async () => {
      const pluginNames = ['cms', 'non-existent', 'analytics'];

      mockPluginService.disablePlugin
        .mockResolvedValueOnce({ name: 'cms', enabled: false, priority: 1, dependencies: [] } as PluginConfig)
        .mockRejectedValueOnce(new Error('Plugin not found'))
        .mockResolvedValueOnce({ name: 'analytics', enabled: false, priority: 1, dependencies: [] } as PluginConfig);

      const result = await service.batchDisable(pluginNames);

      expect(result.total).toBe(3);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(1);
      expect(result.success).toBe(false);
    });
  });

  describe('batchUnpublish', () => {
    it('should unpublish all plugins successfully', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockConfigs: PluginConfig[] = pluginNames.map(name => ({
        name,
        enabled: true,
        priority: 1,
        dependencies: [],
        metadata: { version: '1.0.0' },
      }));

      mockPluginService.unpublishPlugin
        .mockResolvedValueOnce(mockConfigs[0])
        .mockResolvedValueOnce(mockConfigs[1]);

      const result = await service.batchUnpublish(pluginNames);

      expect(result.operation).toBe(BatchOperationType.UNPUBLISH);
      expect(result.total).toBe(2);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(0);
      expect(result.success).toBe(true);
    });
  });

  describe('batchReload', () => {
    it('should reload all plugins successfully', async () => {
      const pluginNames = ['cms', 'analytics'];
      const mockResults: PluginReloadResult[] = pluginNames.map(name => ({
        success: true,
        pluginName: name,
        message: `Plugin "${name}" reloaded successfully`,
        status: 'loaded' as any,
      }));

      mockPluginService.reloadPlugin
        .mockResolvedValueOnce(mockResults[0])
        .mockResolvedValueOnce(mockResults[1]);

      const result = await service.batchReload(pluginNames);

      expect(result.operation).toBe(BatchOperationType.RELOAD);
      expect(result.total).toBe(2);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(0);
      expect(result.success).toBe(true);
    });

    it('should handle partial success', async () => {
      const pluginNames = ['cms', 'failing-plugin', 'analytics'];

      mockPluginService.reloadPlugin
        .mockResolvedValueOnce({
          success: true,
          pluginName: 'cms',
          message: 'Success',
          status: 'loaded' as any,
        })
        .mockRejectedValueOnce(new Error('Reload failed'))
        .mockResolvedValueOnce({
          success: true,
          pluginName: 'analytics',
          message: 'Success',
          status: 'loaded' as any,
        });

      const result = await service.batchReload(pluginNames);

      expect(result.total).toBe(3);
      expect(result.successCount).toBe(2);
      expect(result.failedCount).toBe(1);
      expect(result.success).toBe(false);
    });
  });

  describe('getMaxBatchSize', () => {
    it('should return MAX_BATCH_SIZE', () => {
      expect(service.getMaxBatchSize()).toBe(MAX_BATCH_SIZE);
    });
  });

  describe('executeBatchOperation detailed results', () => {
    it('should include detailed results for each plugin', async () => {
      const pluginNames = ['success-1', 'fail-1', 'success-2'];

      mockPluginService.enablePlugin
        .mockResolvedValueOnce({ name: 'success-1', enabled: true, priority: 1, dependencies: [] } as PluginConfig)
        .mockRejectedValueOnce(new Error('Failed to enable'))
        .mockResolvedValueOnce({ name: 'success-2', enabled: true, priority: 1, dependencies: [] } as PluginConfig);

      const result = await service.batchEnable(pluginNames);

      expect(result.results.length).toBe(3);

      const success1 = result.results.find(r => r.pluginName === 'success-1');
      const fail1 = result.results.find(r => r.pluginName === 'fail-1');
      const success2 = result.results.find(r => r.pluginName === 'success-2');

      expect(success1?.success).toBe(true);
      expect(success1?.data).toBeDefined();

      expect(fail1?.success).toBe(false);
      expect(fail1?.error).toBe('Failed to enable');

      expect(success2?.success).toBe(true);
    });
  });
});
