import { Injectable, Logger } from '@nestjs/common';

export interface ConnectionThrottleConfig {
  maxConnectionsPerUser: number;
  maxConnectionsPerIp: number;
  connectionWindowMs: number;
  maxConnectionsPerWindow: number;
}

export interface RateLimitResult {
  allowed: boolean;
  reason?: string;
  retryAfter?: number;
  remaining?: number;
}

interface UserConnectionInfo {
  count: number;
  clientIds: Set<string>;
}

interface IpConnectionInfo {
  count: number;
  clientIds: Set<string>;
}

interface ConnectionAttempt {
  timestamp: number;
  userId?: string;
  ip: string;
}

@Injectable()
export class ConnectionThrottleService {
  private readonly logger = new Logger(ConnectionThrottleService.name);

  private readonly config: ConnectionThrottleConfig = {
    maxConnectionsPerUser: 10,
    maxConnectionsPerIp: 50,
    connectionWindowMs: 60000,
    maxConnectionsPerWindow: 100,
  };

  private readonly userConnections: Map<string, UserConnectionInfo> = new Map();
  private readonly ipConnections: Map<string, IpConnectionInfo> = new Map();
  private readonly connectionAttempts: ConnectionAttempt[] = [];

  constructor() {
    this.logger.log(
      `ConnectionThrottleService initialized with config: ${JSON.stringify(this.config)}`,
    );
  }

  canConnect(userId: string | undefined, ip: string): RateLimitResult {
    const userResult = this.checkUserLimit(userId);
    if (!userResult.allowed) {
      this.logger.warn(
        `Connection rejected for user ${userId || 'anonymous'}: ${userResult.reason}`,
      );
      return userResult;
    }

    const ipResult = this.checkIpLimit(ip);
    if (!ipResult.allowed) {
      this.logger.warn(
        `Connection rejected for IP ${ip}: ${ipResult.reason}`,
      );
      return ipResult;
    }

    const rateLimitResult = this.checkRateLimit(userId, ip);
    if (!rateLimitResult.allowed) {
      this.logger.warn(
        `Connection rejected due to rate limit: user=${userId || 'anonymous'}, ip=${ip}`,
      );
      return rateLimitResult;
    }

    return { allowed: true };
  }

  registerConnection(clientId: string, userId: string | undefined, ip: string): void {
    if (userId) {
      const userInfo = this.userConnections.get(userId) || {
        count: 0,
        clientIds: new Set(),
      };
      userInfo.count++;
      userInfo.clientIds.add(clientId);
      this.userConnections.set(userId, userInfo);
    }

    const ipInfo = this.ipConnections.get(ip) || {
      count: 0,
      clientIds: new Set(),
    };
    ipInfo.count++;
    ipInfo.clientIds.add(clientId);
    this.ipConnections.set(ip, ipInfo);

    this.connectionAttempts.push({
      timestamp: Date.now(),
      userId,
      ip,
    });

    this.logger.debug(
      `Connection registered: clientId=${clientId}, user=${userId || 'anonymous'}, ip=${ip}`,
    );
  }

  unregisterConnection(clientId: string, userId: string | undefined, ip: string): void {
    if (userId) {
      const userInfo = this.userConnections.get(userId);
      if (userInfo) {
        userInfo.clientIds.delete(clientId);
        userInfo.count = userInfo.clientIds.size;
        if (userInfo.count === 0) {
          this.userConnections.delete(userId);
        }
      }
    }

    const ipInfo = this.ipConnections.get(ip);
    if (ipInfo) {
      ipInfo.clientIds.delete(clientId);
      ipInfo.count = ipInfo.clientIds.size;
      if (ipInfo.count === 0) {
        this.ipConnections.delete(ip);
      }
    }

    this.logger.debug(
      `Connection unregistered: clientId=${clientId}, user=${userId || 'anonymous'}, ip=${ip}`,
    );
  }

  private checkUserLimit(userId: string | undefined): RateLimitResult {
    if (!userId) {
      return { allowed: true };
    }

    const userInfo = this.userConnections.get(userId);
    if (userInfo && userInfo.count >= this.config.maxConnectionsPerUser) {
      return {
        allowed: false,
        reason: `Maximum connections per user exceeded (${this.config.maxConnectionsPerUser})`,
      };
    }

    return { allowed: true };
  }

  private checkIpLimit(ip: string): RateLimitResult {
    const ipInfo = this.ipConnections.get(ip);
    if (ipInfo && ipInfo.count >= this.config.maxConnectionsPerIp) {
      return {
        allowed: false,
        reason: `Maximum connections per IP exceeded (${this.config.maxConnectionsPerIp})`,
      };
    }

    return { allowed: true };
  }

  private checkRateLimit(userId: string | undefined, ip: string): RateLimitResult {
    const now = Date.now();
    const windowStart = now - this.config.connectionWindowMs;

    while (
      this.connectionAttempts.length > 0 &&
      this.connectionAttempts[0].timestamp < windowStart
    ) {
      this.connectionAttempts.shift();
    }

    const recentAttempts = this.connectionAttempts.filter(
      (attempt) => attempt.timestamp >= windowStart,
    );

    const userAttempts = userId
      ? recentAttempts.filter((attempt) => attempt.userId === userId)
      : [];

    const ipAttempts = recentAttempts.filter((attempt) => attempt.ip === ip);

    if (userAttempts.length >= this.config.maxConnectionsPerWindow) {
      const oldestInWindow = Math.min(...userAttempts.map((a) => a.timestamp));
      const retryAfter = Math.ceil(
        (oldestInWindow + this.config.connectionWindowMs - now) / 1000,
      );
      return {
        allowed: false,
        reason: 'Rate limit exceeded for user',
        retryAfter,
      };
    }

    if (ipAttempts.length >= this.config.maxConnectionsPerWindow * 2) {
      const oldestInWindow = Math.min(...ipAttempts.map((a) => a.timestamp));
      const retryAfter = Math.ceil(
        (oldestInWindow + this.config.connectionWindowMs - now) / 1000,
      );
      return {
        allowed: false,
        reason: 'Rate limit exceeded for IP',
        retryAfter,
      };
    }

    return { allowed: true };
  }

  getStats(): {
    totalConnections: number;
    usersWithConnections: number;
    ipsWithConnections: number;
    config: ConnectionThrottleConfig;
  } {
    let totalConnections = 0;
    for (const info of this.userConnections.values()) {
      totalConnections += info.count;
    }
    for (const info of this.ipConnections.values()) {
      totalConnections += info.count;
    }

    return {
      totalConnections,
      usersWithConnections: this.userConnections.size,
      ipsWithConnections: this.ipConnections.size,
      config: { ...this.config },
    };
  }

  getUserConnectionCount(userId: string): number {
    return this.userConnections.get(userId)?.count ?? 0;
  }

  getIpConnectionCount(ip: string): number {
    return this.ipConnections.get(ip)?.count ?? 0;
  }

  updateConfig(newConfig: Partial<ConnectionThrottleConfig>): void {
    Object.assign(this.config, newConfig);
    this.logger.log(`ConnectionThrottleService config updated: ${JSON.stringify(this.config)}`);
  }
}
