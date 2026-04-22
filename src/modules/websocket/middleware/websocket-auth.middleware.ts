import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';
import { ExtendedError } from 'socket.io/dist/namespace';
import { WebSocketErrorCodes, createErrorMessage } from '../types/websocket.types';

@Injectable()
export class WebSocketAuthMiddleware {
  constructor(private readonly jwtService: JwtService) {}

  use(socket: Socket, next: (err?: ExtendedError) => void): void {
    try {
      const token = this.extractToken(socket);

      if (!token) {
        return next(this.createAuthError('Authentication token required'));
      }

      try {
        const payload = this.jwtService.verify(token);
        (socket as any).user = {
          id: payload.sub,
          username: payload.username,
        };
        next();
      } catch (jwtError) {
        if (jwtError.name === 'TokenExpiredError') {
          return next(this.createAuthError('Token has expired', WebSocketErrorCodes.TOKEN_EXPIRED));
        }
        return next(this.createAuthError('Invalid token', WebSocketErrorCodes.INVALID_TOKEN));
      }
    } catch (error) {
      return next(
        this.createAuthError('Authentication failed', WebSocketErrorCodes.INTERNAL_ERROR),
      );
    }
  }

  private extractToken(socket: Socket): string | null {
    const authHeader = socket.handshake.auth?.token;
    if (authHeader) {
      return authHeader;
    }

    const queryToken = socket.handshake.query?.token;
    if (queryToken && typeof queryToken === 'string') {
      return queryToken;
    }

    const bearerHeader = socket.handshake.headers?.authorization;
    if (bearerHeader && bearerHeader.startsWith('Bearer ')) {
      return bearerHeader.substring(7);
    }

    return null;
  }

  private createAuthError(message: string, code: string = WebSocketErrorCodes.UNAUTHORIZED): Error {
    const error = new Error(JSON.stringify(
      createErrorMessage(code, message),
    ));
    (error as any).data = {
      code,
      message,
    };
    return error;
  }
}
