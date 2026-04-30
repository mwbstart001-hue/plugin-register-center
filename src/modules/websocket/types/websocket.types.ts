export enum PluginEventType {
  CREATED = 'plugin:created',
  UPDATED = 'plugin:updated',
  DELETED = 'plugin:deleted',
  ENABLED = 'plugin:enabled',
  DISABLED = 'plugin:disabled',
  PUBLISHED = 'plugin:published',
  UNPUBLISHED = 'plugin:unpublished',
  VERSION_CHANGED = 'plugin:version_changed',
}

export enum SubscriptionIdentifierType {
  UUID = 'uuid',
  NAME = 'name',
}

export enum WebSocketEvent {
  CONNECTION = 'connection',
  DISCONNECT = 'disconnect',
  AUTHENTICATE = 'authenticate',
  AUTHENTICATED = 'authenticated',
  UNAUTHORIZED = 'unauthorized',
  SUBSCRIBE = 'subscribe',
  UNSUBSCRIBE = 'unsubscribe',
  SUBSCRIBED = 'subscribed',
  UNSUBSCRIBED = 'unsubscribed',
  ERROR = 'error',
  PLUGIN_NOTIFICATION = 'plugin:notification',
  GET_SUBSCRIPTIONS = 'subscriptions:get',
  SUBSCRIPTIONS_LIST = 'subscriptions:list',
}

export interface PluginEventData {
  pluginId: string;
  pluginName: string;
  eventType: PluginEventType;
  timestamp: string;
  details: PluginEventDetails;
}

export interface PluginEventDetails {
  previousState?: PluginState;
  currentState?: PluginState;
  metadata?: Record<string, any>;
  changedFields?: string[];
}

export interface PluginState {
  name: string;
  enabled: boolean;
  active: boolean;
  priority?: number;
  version?: string;
  description?: string;
}

export interface WebSocketMessage<T = any> {
  event: string;
  timestamp: string;
  data: T;
}

export interface SubscribePayload {
  /**
   * 订阅的插件标识符列表
   * 支持两种格式：
   * - UUID 格式：如 "550e8400-e29b-41d4-a716-446655440000"
   * - 插件名称：如 "cms"、"auth" 等
   * 注意：字段名保持 pluginNames 是为了向后兼容
   */
  pluginNames: string[];
}

export interface UnsubscribePayload {
  /**
   * 取消订阅的插件标识符列表
   * 支持两种格式：UUID 或插件名称
   * 注意：字段名保持 pluginNames 是为了向后兼容
   */
  pluginNames: string[];
}

export interface SubscribeResult {
  success: boolean;
  pluginId: string;
  identifierType: SubscriptionIdentifierType;
  identifier: string;
  message?: string;
}

export interface UnsubscribeResult {
  success: boolean;
  pluginId: string;
  identifierType: SubscriptionIdentifierType;
  identifier: string;
  message?: string;
}

export interface ConnectionInfo {
  clientId: string;
  userId: string;
  username: string;
  connectedAt: Date;
  subscriptions: string[];
}

export interface WebSocketError {
  code: string;
  message: string;
  details?: any;
}

export const WebSocketErrorCodes = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUUID(uuid: string): boolean {
  if (!uuid || typeof uuid !== 'string') {
    return false;
  }
  return UUID_REGEX.test(uuid.trim());
}

export function createPluginNotification(
  pluginId: string,
  pluginName: string,
  eventType: PluginEventType,
  details: PluginEventDetails,
): WebSocketMessage<PluginEventData> {
  return {
    event: WebSocketEvent.PLUGIN_NOTIFICATION,
    timestamp: new Date().toISOString(),
    data: {
      pluginId,
      pluginName,
      eventType,
      timestamp: new Date().toISOString(),
      details,
    },
  };
}

export function createErrorMessage(
  code: string,
  message: string,
  details?: any,
): WebSocketMessage<WebSocketError> {
  return {
    event: WebSocketEvent.ERROR,
    timestamp: new Date().toISOString(),
    data: {
      code,
      message,
      details,
    },
  };
}
