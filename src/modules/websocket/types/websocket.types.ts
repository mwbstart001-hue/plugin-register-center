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
  pluginNames: string[];
}

export interface UnsubscribePayload {
  pluginNames: string[];
}

export interface SubscribeResult {
  success: boolean;
  pluginName: string;
  message?: string;
}

export interface UnsubscribeResult {
  success: boolean;
  pluginName: string;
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

export function createPluginNotification(
  pluginName: string,
  eventType: PluginEventType,
  details: PluginEventDetails,
): WebSocketMessage<PluginEventData> {
  return {
    event: WebSocketEvent.PLUGIN_NOTIFICATION,
    timestamp: new Date().toISOString(),
    data: {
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
