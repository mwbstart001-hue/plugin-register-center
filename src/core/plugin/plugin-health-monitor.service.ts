import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  HealthStatus,
  PluginHealthCheck,
  HealthMetrics,
  DegradationStrategy,
  HealthMonitorConfig,
  PluginHealthRecord,
  HealthCheckEvent,
} from './plugin.types';
import {
  getEnabledPlugins,
  getPluginConfig,
  getAllPluginsConfig,
  setPluginEnabled,
  PluginConfig,
} from '../../plugins.config';
import { PluginState, PluginEventType } from '../../modules/websocket/types/websocket.types';
import { PluginRegistryModule } from './plugin-registry.module';

const PLUGIN_HEALTH_CHECK_EVENT = 'plugin:health_check';

@Injectable()
export class PluginHealthMonitorService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PluginHealthMonitorService.name);
  private healthRecords: Map<string, PluginHealthRecord> = new Map();
  private checkIntervalId: NodeJS.Timeout | null = null;
  private pluginRegistry: Map<string, PluginHealthCheck> = new Map();
  private isRunning = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  onModuleInit() {
    this.startMonitoring();
  }

  onModuleDestroy() {
    this.stopMonitoring();
  }

  startMonitoring(): void {
    if (this.isRunning) {
      this.logger.warn('Health monitor is already running');
      return;
    }

    const config = this.getMonitorConfig();
    this.logger.log(
      `Starting plugin health monitor with interval: ${config.checkInterval}ms, strategy: ${config.degradationStrategy}`,
    );

    this.isRunning = true;
    this.scheduleNextCheck(config.checkInterval);
  }

  stopMonitoring(): void {
    if (this.checkIntervalId) {
      clearTimeout(this.checkIntervalId);
      this.checkIntervalId = null;
    }
    this.isRunning = false;
    this.logger.log('Plugin health monitor stopped');
  }

  registerPlugin(pluginName: string, plugin: PluginHealthCheck): void {
    this.pluginRegistry.set(pluginName, plugin);
    this.logger.log(`Registered plugin for health check: ${pluginName}`);
  }

  unregisterPlugin(pluginName: string): void {
    this.pluginRegistry.delete(pluginName);
    this.healthRecords.delete(pluginName);
    this.logger.log(`Unregistered plugin from health check: ${pluginName}`);
  }

  async checkAllPlugins(): Promise<void> {
    const enabledPlugins = getEnabledPlugins();
    const checkPromises = enabledPlugins.map((pluginName) =>
      this.checkPluginHealth(pluginName),
    );

    await Promise.allSettled(checkPromises);
  }

  async checkPluginHealth(pluginName: string): Promise<HealthStatus> {
    const plugin = this.pluginRegistry.get(pluginName);
    
    if (!plugin) {
      const status: HealthStatus = {
        healthy: true,
        message: 'Plugin does not implement health check interface',
      };
      this.updateHealthRecord(pluginName, status);
      return status;
    }

    let status: HealthStatus;
    const startTime = Date.now();

    try {
      status = await Promise.race([
        plugin.check(),
        this.createTimeoutPromise(),
      ]);

      const responseTime = Date.now() - startTime;
      status.metrics = {
        ...status.metrics,
        responseTime,
      };
    } catch (error) {
      status = {
        healthy: false,
        message: error instanceof Error ? error.message : 'Health check failed',
        metrics: {
          responseTime: Date.now() - startTime,
          errorRate: 1,
        },
      };
    }

    this.updateHealthRecord(pluginName, status);
    return status;
  }

  getHealthRecord(pluginName: string): PluginHealthRecord | undefined {
    return this.healthRecords.get(pluginName);
  }

  getAllHealthRecords(): Map<string, PluginHealthRecord> {
    return new Map(this.healthRecords);
  }

  getPluginHealthStatus(pluginName: string): {
    pluginName: string;
    config: PluginConfig | undefined;
    healthRecord: PluginHealthRecord | undefined;
    isActive: boolean;
  } {
    return {
      pluginName,
      config: getPluginConfig(pluginName),
      healthRecord: this.healthRecords.get(pluginName),
      isActive: PluginRegistryModule.isPluginActive(pluginName),
    };
  }

  getAllPluginsHealthStatus(): Array<{
    pluginName: string;
    config: PluginConfig | undefined;
    healthRecord: PluginHealthRecord | undefined;
    isActive: boolean;
  }> {
    const allPluginsConfig = getAllPluginsConfig();
    const allPlugins = Object.keys(allPluginsConfig);
    const enabledPlugins = getEnabledPlugins();
    const allPluginNames = new Set([...allPlugins, ...enabledPlugins]);
    
    return Array.from(allPluginNames).map((pluginName) =>
      this.getPluginHealthStatus(pluginName),
    );
  }

  private scheduleNextCheck(interval: number): void {
    if (!this.isRunning) return;

    this.checkIntervalId = setTimeout(async () => {
      try {
        await this.checkAllPlugins();
      } catch (error) {
        this.logger.error(
          `Error during health check cycle: ${error instanceof Error ? error.message : error}`,
        );
      } finally {
        if (this.isRunning) {
          const config = this.getMonitorConfig();
          this.scheduleNextCheck(config.checkInterval);
        }
      }
    }, interval);
  }

  private updateHealthRecord(
    pluginName: string,
    status: HealthStatus,
  ): void {
    const existingRecord = this.healthRecords.get(pluginName);
    const config = this.getMonitorConfig();

    let consecutiveFailures = existingRecord?.consecutiveFailures || 0;
    let wasDegraded = existingRecord?.isDegraded || false;

    if (status.healthy) {
      if (consecutiveFailures > 0) {
        this.emitRecoveryEvent(pluginName, status, consecutiveFailures);
      }
      consecutiveFailures = 0;
    } else {
      consecutiveFailures++;
    }

    const isDegraded = consecutiveFailures >= config.degradedThreshold;

    const record: PluginHealthRecord = {
      pluginName,
      status,
      checkedAt: new Date(),
      consecutiveFailures,
      isDegraded,
    };

    this.healthRecords.set(pluginName, record);

    this.checkAndApplyDegradation(pluginName, record, config, wasDegraded);
  }

  private checkAndApplyDegradation(
    pluginName: string,
    record: PluginHealthRecord,
    config: HealthMonitorConfig,
    wasDegraded: boolean,
  ): void {
    const { consecutiveFailures, isDegraded } = record;

    if (consecutiveFailures === config.alertThreshold) {
      this.emitAlertEvent(pluginName, record);
    }

    if (isDegraded && !wasDegraded) {
      this.emitDegradedEvent(pluginName, record);
    }

    if (
      consecutiveFailures >= config.disableThreshold &&
      config.degradationStrategy === DegradationStrategy.AUTO_DISABLE
    ) {
      this.autoDisablePlugin(pluginName, record);
    }

    if (
      consecutiveFailures >= config.disableThreshold &&
      config.degradationStrategy === DegradationStrategy.AUTO_RESTART
    ) {
      this.autoRestartPlugin(pluginName, record);
    }
  }

  private emitAlertEvent(
    pluginName: string,
    record: PluginHealthRecord,
  ): void {
    const event: HealthCheckEvent = {
      pluginName,
      eventType: 'alert',
      consecutiveFailures: record.consecutiveFailures,
      status: record.status,
      timestamp: new Date().toISOString(),
    };

    this.logger.warn(
      `Health check alert for plugin ${pluginName}: ${record.status.message}`,
    );

    this.eventEmitter.emit(PLUGIN_HEALTH_CHECK_EVENT, event);
    this.emitPluginNotification(pluginName, 'alert', event);
  }

  private emitDegradedEvent(
    pluginName: string,
    record: PluginHealthRecord,
  ): void {
    const event: HealthCheckEvent = {
      pluginName,
      eventType: 'degraded',
      consecutiveFailures: record.consecutiveFailures,
      status: record.status,
      timestamp: new Date().toISOString(),
    };

    this.logger.error(
      `Plugin ${pluginName} is now degraded after ${record.consecutiveFailures} consecutive failures`,
    );

    this.eventEmitter.emit(PLUGIN_HEALTH_CHECK_EVENT, event);
    this.emitPluginNotification(pluginName, 'degraded', event);
  }

  private emitRecoveryEvent(
    pluginName: string,
    status: HealthStatus,
    previousFailures: number,
  ): void {
    const event: HealthCheckEvent = {
      pluginName,
      eventType: 'recovered',
      consecutiveFailures: 0,
      status,
      timestamp: new Date().toISOString(),
    };

    this.logger.log(
      `Plugin ${pluginName} has recovered after ${previousFailures} consecutive failures`,
    );

    this.eventEmitter.emit(PLUGIN_HEALTH_CHECK_EVENT, event);
    this.emitPluginNotification(pluginName, 'recovered', event);
  }

  private autoDisablePlugin(
    pluginName: string,
    record: PluginHealthRecord,
  ): void {
    const event: HealthCheckEvent = {
      pluginName,
      eventType: 'disabled',
      consecutiveFailures: record.consecutiveFailures,
      status: record.status,
      timestamp: new Date().toISOString(),
    };

    const config = getPluginConfig(pluginName);
    if (config?.enabled) {
      setPluginEnabled(pluginName, false);
      this.logger.error(
        `Auto-disabled plugin ${pluginName} after ${record.consecutiveFailures} consecutive health check failures`,
      );

      this.eventEmitter.emit(PLUGIN_HEALTH_CHECK_EVENT, event);
      this.emitPluginNotification(pluginName, 'disabled', event);
    }
  }

  private autoRestartPlugin(
    pluginName: string,
    record: PluginHealthRecord,
  ): void {
    this.logger.warn(
      `Auto-restart strategy requested for plugin ${pluginName}, but not yet implemented. Falling back to alert only.`,
    );

    const event: HealthCheckEvent = {
      pluginName,
      eventType: 'alert',
      consecutiveFailures: record.consecutiveFailures,
      status: record.status,
      timestamp: new Date().toISOString(),
    };

    this.eventEmitter.emit(PLUGIN_HEALTH_CHECK_EVENT, event);
    this.emitPluginNotification(pluginName, 'alert', event);
  }

  private emitPluginNotification(
    pluginName: string,
    eventType: string,
    event: HealthCheckEvent,
  ): void {
    const config = getPluginConfig(pluginName);
    const state: PluginState = {
      name: pluginName,
      enabled: config?.enabled ?? false,
      active: PluginRegistryModule.isPluginActive(pluginName),
      priority: config?.priority,
      version: config?.metadata?.version,
      description: config?.metadata?.description,
    };

    this.eventEmitter.emit(PluginEventType.UPDATED, {
      pluginId: pluginName,
      pluginName,
      eventType: PluginEventType.UPDATED,
      timestamp: new Date().toISOString(),
      details: {
        currentState: state,
        metadata: {
          healthEventType: eventType,
          consecutiveFailures: event.consecutiveFailures,
          healthStatus: event.status,
        },
      },
    });
  }

  private createTimeoutPromise(): Promise<never> {
    return new Promise((_, reject) => {
      const timeout = this.configService.get<number>(
        'HEALTH_CHECK_TIMEOUT',
        5000,
      );
      setTimeout(
        () => reject(new Error(`Health check timed out after ${timeout}ms`)),
        timeout,
      );
    });
  }

  private getMonitorConfig(): HealthMonitorConfig {
    const checkInterval =
      this.configService.get<number>('HEALTH_CHECK_INTERVAL', 30000);

    const strategyStr = this.configService.get<string>(
      'DEGRADATION_STRATEGY',
      DegradationStrategy.ALERT_ONLY,
    );

    const degradationStrategy =
      Object.values(DegradationStrategy).includes(
        strategyStr as DegradationStrategy,
      )
        ? (strategyStr as DegradationStrategy)
        : DegradationStrategy.ALERT_ONLY;

    return {
      checkInterval,
      degradationStrategy,
      alertThreshold: this.configService.get<number>(
        'ALERT_THRESHOLD',
        3,
      ),
      degradedThreshold: this.configService.get<number>(
        'DEGRADED_THRESHOLD',
        5,
      ),
      disableThreshold: this.configService.get<number>(
        'DISABLE_THRESHOLD',
        10,
      ),
    };
  }
}
