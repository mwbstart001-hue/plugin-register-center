import { Test, TestingModule } from '@nestjs/testing';
import {
  ConnectionThrottleService,
  ConnectionThrottleConfig,
} from './connection-throttle.service';

describe('ConnectionThrottleService', () => {
  let service: ConnectionThrottleService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ConnectionThrottleService],
    }).compile();

    service = module.get<ConnectionThrottleService>(ConnectionThrottleService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('canConnect - user limit', () => {
    it('should allow connection when user under limit', () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      for (let i = 0; i < 9; i++) {
        service.registerConnection(`client-${i}`, userId, ip);
      }

      const result = service.canConnect(userId, ip);

      expect(result.allowed).toBe(true);
    });

    it('should reject when user exceeds max connections', () => {
      const userId = 'user-2';
      const ip = '192.168.1.2';

      for (let i = 0; i < 10; i++) {
        service.registerConnection(`client-${i}`, userId, ip);
      }

      const result = service.canConnect(userId, ip);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Maximum connections per user');
    });

    it('should not limit anonymous users (no userId)', () => {
      const ip = '192.168.1.3';

      for (let i = 0; i < 20; i++) {
        service.registerConnection(`client-${i}`, undefined, ip);
      }

      const result = service.canConnect(undefined, ip);

      expect(result.allowed).toBe(true);
    });
  });

  describe('canConnect - IP limit', () => {
    it('should allow connection when IP under limit', () => {
      const ip = '192.168.1.1';

      for (let i = 0; i < 49; i++) {
        service.registerConnection(`client-${i}`, `user-${i % 10}`, ip);
      }

      const result = service.canConnect('new-user', ip);

      expect(result.allowed).toBe(true);
    });

    it('should reject when IP exceeds max connections', () => {
      const ip = '192.168.1.2';

      for (let i = 0; i < 50; i++) {
        service.registerConnection(`client-${i}`, `user-${i % 10}`, ip);
      }

      const result = service.canConnect('user-0', ip);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Maximum connections per IP');
    });
  });

  describe('canConnect - rate limit', () => {
    it('should allow connection within rate limit', () => {
      const userId = 'user-rate-1';
      const ip = '192.168.1.1';

      service.updateConfig({
        maxConnectionsPerUser: 100,
        maxConnectionsPerIp: 200,
      });

      for (let i = 0; i < 50; i++) {
        service.registerConnection(`client-${i}`, userId, ip);
      }

      const result = service.canConnect(userId, ip);

      expect(result.allowed).toBe(true);
    });

    it('should reject when user rate limit exceeded', () => {
      const userId = 'user-rate-2';
      const ip = '192.168.1.2';

      service.updateConfig({
        maxConnectionsPerUser: 200,
        maxConnectionsPerIp: 200,
        maxConnectionsPerWindow: 10,
      });

      for (let i = 0; i < 10; i++) {
        service.registerConnection(`client-${i}`, userId, ip);
      }

      const result = service.canConnect(userId, ip);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Rate limit exceeded for user');
      expect(result.retryAfter).toBeDefined();
    });

    it('should reject when IP rate limit exceeded', () => {
      const ip = '192.168.1.3';

      service.updateConfig({
        maxConnectionsPerUser: 100,
        maxConnectionsPerIp: 200,
        maxConnectionsPerWindow: 10,
      });

      for (let i = 0; i < 25; i++) {
        service.registerConnection(`client-${i}`, `user-${i}`, ip);
      }

      const result = service.canConnect('new-user', ip);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Rate limit exceeded for IP');
    });
  });

  describe('registerConnection and unregisterConnection', () => {
    it('should track user connections', () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      service.registerConnection('client-1', userId, ip);
      service.registerConnection('client-2', userId, ip);

      expect(service.getUserConnectionCount(userId)).toBe(2);

      service.unregisterConnection('client-1', userId, ip);

      expect(service.getUserConnectionCount(userId)).toBe(1);
    });

    it('should track IP connections', () => {
      const ip = '192.168.1.1';

      service.registerConnection('client-1', 'user-1', ip);
      service.registerConnection('client-2', 'user-2', ip);
      service.registerConnection('client-3', 'user-3', ip);

      expect(service.getIpConnectionCount(ip)).toBe(3);

      service.unregisterConnection('client-1', 'user-1', ip);

      expect(service.getIpConnectionCount(ip)).toBe(2);
    });

    it('should clean up when all connections unregistered', () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      service.registerConnection('client-1', userId, ip);
      service.unregisterConnection('client-1', userId, ip);

      expect(service.getUserConnectionCount(userId)).toBe(0);
      expect(service.getIpConnectionCount(ip)).toBe(0);
    });
  });

  describe('getStats', () => {
    it('should return correct stats', () => {
      service.registerConnection('client-1', 'user-1', '192.168.1.1');
      service.registerConnection('client-2', 'user-1', '192.168.1.1');
      service.registerConnection('client-3', 'user-2', '192.168.1.2');

      const stats = service.getStats();

      expect(stats.usersWithConnections).toBe(2);
      expect(stats.ipsWithConnections).toBe(2);
    });

    it('should return config in stats', () => {
      const stats = service.getStats();

      expect(stats.config).toBeDefined();
      expect(stats.config.maxConnectionsPerUser).toBe(10);
      expect(stats.config.maxConnectionsPerIp).toBe(50);
      expect(stats.config.connectionWindowMs).toBe(60000);
      expect(stats.config.maxConnectionsPerWindow).toBe(100);
    });
  });

  describe('updateConfig', () => {
    it('should update configuration', () => {
      service.updateConfig({
        maxConnectionsPerUser: 5,
        maxConnectionsPerWindow: 50,
      });

      const stats = service.getStats();

      expect(stats.config.maxConnectionsPerUser).toBe(5);
      expect(stats.config.maxConnectionsPerWindow).toBe(50);
      expect(stats.config.maxConnectionsPerIp).toBe(50);
    });

    it('should respect new limits after update', () => {
      service.updateConfig({
        maxConnectionsPerUser: 2,
      });

      service.registerConnection('client-1', 'user-1', '192.168.1.1');
      service.registerConnection('client-2', 'user-1', '192.168.1.1');

      const result = service.canConnect('user-1', '192.168.1.1');

      expect(result.allowed).toBe(false);
    });
  });

  describe('getUserConnectionCount and getIpConnectionCount', () => {
    it('should return 0 for non-existent user', () => {
      expect(service.getUserConnectionCount('non-existent')).toBe(0);
    });

    it('should return 0 for non-existent IP', () => {
      expect(service.getIpConnectionCount('10.0.0.1')).toBe(0);
    });

    it('should return correct count for existing user', () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      service.registerConnection('client-1', userId, ip);
      service.registerConnection('client-2', userId, ip);

      expect(service.getUserConnectionCount(userId)).toBe(2);
    });

    it('should return correct count for existing IP', () => {
      const ip = '192.168.1.1';

      service.registerConnection('client-1', 'user-1', ip);
      service.registerConnection('client-2', 'user-2', ip);
      service.registerConnection('client-3', 'user-3', ip);

      expect(service.getIpConnectionCount(ip)).toBe(3);
    });
  });

  describe('edge cases', () => {
    it('should handle unregistering same connection multiple times', () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      service.registerConnection('client-1', userId, ip);
      service.unregisterConnection('client-1', userId, ip);
      service.unregisterConnection('client-1', userId, ip);

      expect(service.getUserConnectionCount(userId)).toBe(0);
    });

    it('should handle undefined userId gracefully', () => {
      const ip = '192.168.1.1';

      service.registerConnection('client-1', undefined, ip);

      expect(service.getUserConnectionCount('undefined')).toBe(0);
      expect(service.getIpConnectionCount(ip)).toBe(1);
    });

    it('should handle multiple users from same IP', () => {
      const ip = '192.168.1.1';

      for (let i = 0; i < 20; i++) {
        service.registerConnection(`client-${i}`, `user-${i}`, ip);
      }

      expect(service.getIpConnectionCount(ip)).toBe(20);
      for (let i = 0; i < 20; i++) {
        expect(service.getUserConnectionCount(`user-${i}`)).toBe(1);
      }
    });
  });
});
