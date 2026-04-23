import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PluginNotificationGateway } from './gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from './services/subscription-manager.service';
import { WebSocketBroadcasterService } from './services/websocket-broadcaster.service';
import { ConnectionThrottleService } from './services/connection-throttle.service';
import { PluginEventEmitterService } from './services/plugin-event-emitter.service';
import { WebSocketAuthMiddleware } from './middleware/websocket-auth.middleware';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'default-secret'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '7d'),
        },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [
    PluginNotificationGateway,
    SubscriptionManagerService,
    WebSocketBroadcasterService,
    ConnectionThrottleService,
    PluginEventEmitterService,
    WebSocketAuthMiddleware,
  ],
  exports: [
    PluginEventEmitterService,
    SubscriptionManagerService,
    WebSocketBroadcasterService,
    ConnectionThrottleService,
  ],
})
export class WebSocketModule {}
