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

  const testSecret = 'test-secret-key';
  const testUser = { sub: 'user-123', username: 'testuser' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebSocketAuthMiddleware,
        {
          provide: JwtService,
          useValue: new JwtService({
            secret: testSecret,
            signOptions: { expiresIn: '1h' },
          }),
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

  const generateToken = (payload: object, options?: { expiresIn?: string }) => {
    return jwtService.sign(payload, options);
  };

  it('should be defined', () => {
    expect(middleware).toBeDefined();
  });

  describe('token extraction', () => {
    it('should extract token from handshake.auth.token', () => {
      const testToken = generateToken(testUser);
      mockSocket.handshake!.auth = { token: testToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should extract token from query parameter', () => {
      const testToken = generateToken(testUser);
      mockSocket.handshake!.query = { token: testToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should extract token from Authorization header (Bearer)', () => {
      const testToken = generateToken(testUser);
      mockSocket.handshake!.headers = { authorization: `Bearer ${testToken}` };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('authentication success', () => {
    it('should set user on socket and call next without error', () => {
      const testToken = generateToken(testUser);
      mockSocket.handshake!.auth = { token: testToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'user-123',
        username: 'testuser',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should set user with id and username from JWT payload', () => {
      const customUser = { sub: 'custom-user-id', username: 'custom-username' };
      const testToken = generateToken(customUser);
      mockSocket.handshake!.auth = { token: testToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toBeDefined();
      expect((mockSocket as any).user.id).toBe('custom-user-id');
      expect((mockSocket as any).user.username).toBe('custom-username');
    });
  });

  describe('authentication failure - no token', () => {
    it('should return UNAUTHORIZED error when no token provided', () => {
      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = {};
      mockSocket.handshake!.headers = {};

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
      const error = mockNext.mock.calls[0][0];
      expect(error).toBeDefined();
      expect(error.message).toContain('Authentication token required');
    });

    it('should return error when token is empty string', () => {
      mockSocket.handshake!.auth = { token: '' };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should return error when token is null', () => {
      mockSocket.handshake!.auth = { token: null };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('authentication failure - invalid token', () => {
    it('should return error for invalid token', () => {
      mockSocket.handshake!.auth = { token: 'invalid-token-123' };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should return error for token signed with wrong secret', () => {
      const wrongSecretJwtService = new JwtService({ secret: 'wrong-secret' });
      const wrongToken = wrongSecretJwtService.sign(testUser);
      mockSocket.handshake!.auth = { token: wrongToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('authentication failure - expired token', () => {
    it('should return error for expired token', () => {
      const expiredToken = generateToken(testUser, { expiresIn: '-1h' });
      mockSocket.handshake!.auth = { token: expiredToken };

      middleware.use(mockSocket as Socket, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('token priority', () => {
    it('should prefer auth.token over other sources', () => {
      const authToken = generateToken({ sub: 'auth-user', username: 'auth' });
      const queryToken = generateToken({ sub: 'query-user', username: 'query' });
      const headerToken = generateToken({ sub: 'header-user', username: 'header' });

      mockSocket.handshake!.auth = { token: authToken };
      mockSocket.handshake!.query = { token: queryToken };
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'auth-user',
        username: 'auth',
      });
    });

    it('should use query.token when auth.token not available', () => {
      const queryToken = generateToken({ sub: 'query-user', username: 'query' });
      const headerToken = generateToken({ sub: 'header-user', username: 'header' });

      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = { token: queryToken };
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'query-user',
        username: 'query',
      });
    });

    it('should use Authorization header when other sources not available', () => {
      const headerToken = generateToken({ sub: 'header-user', username: 'header' });

      mockSocket.handshake!.auth = {};
      mockSocket.handshake!.query = {};
      mockSocket.handshake!.headers = { authorization: `Bearer ${headerToken}` };

      middleware.use(mockSocket as Socket, mockNext);

      expect((mockSocket as any).user).toEqual({
        id: 'header-user',
        username: 'header',
      });
    });
  });
});
