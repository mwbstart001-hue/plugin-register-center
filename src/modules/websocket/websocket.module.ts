import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { PluginNotificationGateway } from './gateways/plugin-notification.gateway';
import { SubscriptionManagerService } from './services/subscription-manager.service';
import { WebSocketBroadcasterService } from './services/websocket-broadcaster.service';
import { ConnectionThrottleService } from './services/connection-throttle.service';
import { PluginEventEmitterService } from './services/plugin-event-emitter.service';
import { PluginIdentifierResolverService } from './services/plugin-identifier-resolver.service';
import { PluginEventListener } from './listeners/plugin-event.listener';
import { WebSocketAuthMiddleware } from './middleware/websocket-auth.middleware';
import { Plugin } from '../../core/entities';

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
    EventEmitterModule,
    TypeOrmModule.forFeature([Plugin]),
  ],
  providers: [
    PluginNotificationGateway,
    SubscriptionManagerService,
    WebSocketBroadcasterService,
    ConnectionThrottleService,
    PluginEventEmitterService,
    PluginIdentifierResolverService,
    PluginEventListener,
    WebSocketAuthMiddleware,
  ],
  exports: [
    PluginEventEmitterService,
    SubscriptionManagerService,
    WebSocketBroadcasterService,
    ConnectionThrottleService,
    PluginIdentifierResolverService,
  ],
})
export class WebSocketModule {}
