import { Injectable, Logger } from '@nestjs/common';
import { PluginCrudService } from './plugin-crud.service';
import { PluginHotReloadService } from './plugin-hot-reload.service';
import {
  PluginConfig,
  PluginReloadResult,
  BatchOperationType,
  SingleOperationResult,
  BatchOperationResult,
} from '../plugin.types';

export const MAX_BATCH_SIZE = 50;

export interface BatchValidationError {
  error: string;
  message: string;
}

@Injectable()
export class PluginBatchService {
  private readonly logger = new Logger(PluginBatchService.name);
  private readonly maxBatchSize: number = MAX_BATCH_SIZE;

  constructor(
    private readonly crudService: PluginCrudService,
    private readonly hotReloadService: PluginHotReloadService,
  ) {}

  validatePluginNames(pluginNames: string[]): BatchValidationError | null {
    if (!Array.isArray(pluginNames)) {
      return {
        error: 'INVALID_INPUT',
        message: 'pluginNames must be an array',
      };
    }

    if (pluginNames.length === 0) {
      return {
        error: 'EMPTY_PLUGIN_LIST',
        message: 'pluginNames array cannot be empty',
      };
    }

    if (pluginNames.length > this.maxBatchSize) {
      return {
        error: 'BATCH_SIZE_EXCEEDED',
        message: `Maximum batch size is ${this.maxBatchSize}, received ${pluginNames.length}`,
      };
    }

    const uniqueNames = new Set(pluginNames);
    if (uniqueNames.size !== pluginNames.length) {
      return {
        error: 'DUPLICATE_PLUGINS',
        message: 'pluginNames array contains duplicate entries',
      };
    }

    for (const name of pluginNames) {
      if (typeof name !== 'string' || name.trim() === '') {
        return {
          error: 'INVALID_PLUGIN_NAME',
          message: 'All plugin names must be non-empty strings',
        };
      }
    }

    return null;
  }

  async batchEnable(
    pluginNames: string[],
  ): Promise<BatchOperationResult<PluginConfig>> {
    return this.executeBatchOperation(
      pluginNames,
      BatchOperationType.ENABLE,
      async (name) => this.crudService.enablePlugin(name),
    );
  }

  async batchDisable(
    pluginNames: string[],
  ): Promise<BatchOperationResult<PluginConfig>> {
    return this.executeBatchOperation(
      pluginNames,
      BatchOperationType.DISABLE,
      async (name) => this.crudService.disablePlugin(name),
    );
  }

  async batchUnpublish(
    pluginNames: string[],
  ): Promise<BatchOperationResult<PluginConfig>> {
    return this.executeBatchOperation(
      pluginNames,
      BatchOperationType.UNPUBLISH,
      async (name) => this.crudService.unpublishPlugin(name),
    );
  }

  async batchReload(
    pluginNames: string[],
  ): Promise<BatchOperationResult<PluginReloadResult>> {
    return this.executeBatchOperation(
      pluginNames,
      BatchOperationType.RELOAD,
      async (name) => this.hotReloadService.reloadPlugin(name),
    );
  }

  private async executeBatchOperation<T>(
    pluginNames: string[],
    operation: BatchOperationType,
    executeSingle: (pluginName: string) => Promise<T>,
  ): Promise<BatchOperationResult<T>> {
    const validationError = this.validatePluginNames(pluginNames);
    if (validationError) {
      throw new Error(validationError.message);
    }

    const results: SingleOperationResult<T>[] = [];
    const successfulPlugins: string[] = [];
    const failedPlugins: string[] = [];

    this.logger.log(`Starting batch ${operation} for ${pluginNames.length} plugins`);

    for (const pluginName of pluginNames) {
      try {
        const result = await executeSingle(pluginName);
        results.push({
          pluginName,
          success: true,
          data: result,
          message: `Successfully executed ${operation} for plugin "${pluginName}"`,
        });
        successfulPlugins.push(pluginName);
        this.logger.log(`Successfully executed ${operation} for plugin "${pluginName}"`);
      } catch (error) {
        const errorMessage = (error as Error).message;
        results.push({
          pluginName,
          success: false,
          error: errorMessage,
          message: `Failed to execute ${operation} for plugin "${pluginName}": ${errorMessage}`,
        });
        failedPlugins.push(pluginName);
        this.logger.warn(
          `Failed to execute ${operation} for plugin "${pluginName}": ${errorMessage}`,
        );
      }
    }

    const successCount = successfulPlugins.length;
    const failedCount = failedPlugins.length;
    const total = pluginNames.length;

    const batchResult: BatchOperationResult<T> = {
      operation,
      total,
      successCount,
      failedCount,
      success: failedCount === 0,
      results,
      successfulPlugins,
      failedPlugins,
    };

    this.logger.log(
      `Batch ${operation} completed: ${successCount}/${total} succeeded, ${failedCount} failed`,
    );

    return batchResult;
  }

  getMaxBatchSize(): number {
    return this.maxBatchSize;
  }
}
