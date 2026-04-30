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

export enum PluginLoadStatus {
  NOT_LOADED = 'not_loaded',
  LOADED = 'loaded',
  LOADING = 'loading',
  UNLOADING = 'unloading',
  ERROR = 'error',
}

export interface PluginLoadResult {
  success: boolean;
  pluginName: string;
  message: string;
  status: PluginLoadStatus;
  error?: string;
  loadedAt?: Date;
}

export interface PluginUnloadResult {
  success: boolean;
  pluginName: string;
  message: string;
  status: PluginLoadStatus;
  error?: string;
  unloadedAt?: Date;
}

export interface PluginReloadResult {
  success: boolean;
  pluginName: string;
  message: string;
  status: PluginLoadStatus;
  unloadResult?: PluginUnloadResult;
  loadResult?: PluginLoadResult;
  error?: string;
}

export interface PluginLoadStatusInfo {
  pluginName: string;
  status: PluginLoadStatus;
  loadedAt?: Date;
  lastReloadedAt?: Date;
  error?: string;
  loadCount: number;
  unloadCount: number;
}

export interface AllPluginsLoadStatus {
  total: number;
  loaded: number;
  loading: number;
  unloading: number;
  notLoaded: number;
  error: number;
  plugins: PluginLoadStatusInfo[];
}

export interface FileChangeEvent {
  type: 'add' | 'change' | 'unlink';
  path: string;
  pluginName: string;
  timestamp: Date;
}

export enum PluginHotReloadEventType {
  PLUGIN_LOADED = 'plugin:loaded',
  PLUGIN_UNLOADED = 'plugin:unloaded',
  PLUGIN_RELOADED = 'plugin:reloaded',
  PLUGIN_LOAD_ERROR = 'plugin:load_error',
  PLUGIN_DETECTED = 'plugin:detected',
  PLUGIN_REMOVED = 'plugin:removed',
}

export interface PluginHotReloadEvent {
  eventType: PluginHotReloadEventType;
  pluginName: string;
  timestamp: string;
  details: {
    status?: PluginLoadStatus;
    message?: string;
    error?: string;
    previousStatus?: PluginLoadStatus;
  };
}

export enum BatchOperationType {
  ENABLE = 'enable',
  DISABLE = 'disable',
  UNPUBLISH = 'unpublish',
  RELOAD = 'reload',
}

export interface BatchOperationRequest {
  pluginNames: string[];
}

export interface SingleOperationResult<T = any> {
  pluginName: string;
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface BatchOperationResult<T = any> {
  operation: BatchOperationType;
  total: number;
  successCount: number;
  failedCount: number;
  success: boolean;
  results: SingleOperationResult<T>[];
  successfulPlugins: string[];
  failedPlugins: string[];
}
