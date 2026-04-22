import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { WebSocketAuthMiddleware } from '../middleware/websocket-auth.middleware';
import { Socket } from 'socket.io';
import { WebSocketErrorCodes } from '../types/websocket.types';

describe('WebSocketAuthMiddleware', () => {
  let middleware: WebSocketAuthMiddleware;
  let jwtService: JwtService;
  let mockSocket: Partial<Socket>;
  let mockNext: jest.Mock;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebSocketAuthMiddleware,
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
          },
        },
      ],
    }).compile();

    middleware = module.get<WebSocketAuthMiddleware>(WebSocketAuthMiddleware);
    jwtService = module.get<JwtService>(JwtService);

    mockSocket = {
      id: 'test-client-id',
      handshake: {
        auth: {},
        query: {},
        headers: {},
      } as any,
    };

    mockNext = jest.fn();
  });

  it('should be defined', () => {
    expect(middleware).toBeDefined();
  });

  describe('token extraction', () => {
    it('should extract token from handshake.auth.token', () => {
      const testToken = 'test-auth-token';
      mockSocket.handshake!.auth = { token: testToken };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(testToken);
    });

    it('should extract token from query parameter', () => {
      const testToken = 'test-query-token';
      mockSocket.handshake!.query = { token: testToken };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(testToken);
    });

    it('should extract token from Authorization header (Bearer)', () => {
      const testToken = 'test-bearer-token';
      mockSocket.handshake!.headers = { authorization: `Bearer ${testToken}` };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(testToken);
    });
  });

  describe('authentication success', () => {
    it('should set user on socket and call next without error', () => {
      const testToken = 'valid-token';
      const payload = { sub: 'user-123', username: 'testuser' };

      mockSocket.handshake!.auth = { token: testToken };
      jest.spyOn(jwtService, 'verify').mockReturnValue(payload);

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('authentication failure', () => {
    it('should return error when no token provided', () => {
      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = {};
      mockSocket.handshake!.headers = {};

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
      const error = mockNext.mock.calls[0][0];
      expect(error).toBeDefined();
    });

    it('should return error for invalid token', () => {
      mockSocket.handshake!.auth = { token: 'invalid-token' };

      jest.spyOn(jwtService, 'verify').mockImplementation(() => {
        throw new Error('Invalid token');
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should return error for expired token', () => {
      mockSocket.handshake!.auth = { token: 'expired-token' };

      const expiredError = new Error('Token expired');
      (expiredError as any).name = 'TokenExpiredError';

      jest.spyOn(jwtService, 'verify').mockImplementation(() => {
        throw expiredError;
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('token priority', () => {
    it('should prefer auth.token over other sources', () => {
      const authToken = 'auth-token';
      const queryToken = 'query-token';
      const headerToken = 'header-token';

      mockSocket.handshake!.auth = { token: authToken };
      mockSocket.handshake!.query = { token: queryToken };
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(authToken);
    });

    it('should use query.token when auth.token not available', () => {
      const queryToken = 'query-token';
      const headerToken = 'header-token';

      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = { token: queryToken };
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(queryToken);
    });

    it('should use Authorization header when other sources not available', () => {
      const headerToken = 'header-token';

      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = {};
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      jest.spyOn(jwtService, 'verify').mockReturnValue({
        sub: 'user-1',
        username: 'testuser',
      });

      middleware.use(mockSocket as Socket, mockNext);

      expect(jwtService.verify).toHaveBeenCalledWith(headerToken);
    });
  });

  describe('token validation', () => {
    it('should handle empty token string', () => {
      mockSocket.handshake!.auth = { token: '' };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should handle null token', () => {
      mockSocket.handshake!.auth = { token: null };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should handle undefined query token', () => {
      mockSocket.handshake!.query = {};

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
