export interface PluginConfig {
  name: string;
  enabled: boolean;
  priority?: number;
  dependencies?: string[];
  metadata?: {
    version?: string;
    description?: string;
    author?: string;
    [key: string]: any;
  };
}

export interface PluginsConfig {
  [pluginName: string]: PluginConfig;
}

export interface HealthMetrics {
  responseTime?: number;
  errorRate?: number;
}

export interface HealthStatus {
  healthy: boolean;
  message?: string;
  metrics?: HealthMetrics;
}

export interface PluginHealthCheck {
  check(): Promise<HealthStatus>;
}

export type HealthCheckable = PluginHealthCheck;

export enum DegradationStrategy {
  ALERT_ONLY = 'alert_only',
  AUTO_DISABLE = 'auto_disable',
  AUTO_RESTART = 'auto_restart',
}

export interface HealthMonitorConfig {
  checkInterval: number;
  degradationStrategy: DegradationStrategy;
  alertThreshold: number;
  degradedThreshold: number;
  disableThreshold: number;
}

export interface PluginHealthRecord {
  pluginName: string;
  status: HealthStatus;
  checkedAt: Date;
  consecutiveFailures: number;
  isDegraded: boolean;
}

export interface HealthCheckEvent {
  pluginName: string;
  eventType: 'alert' | 'degraded' | 'disabled' | 'recovered';
  consecutiveFailures: number;
  status: HealthStatus;
  timestamp: string;
}
