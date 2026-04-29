import { Module, DynamicModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { UserModule } from './modules/user/user.module';
import { NamespaceModule } from './modules/namespace/namespace.module';
import { ConfigModule as CustomConfigModule } from './modules/config/config.module';
import { PermissionModule } from './modules/permission/permission.module';
import { PluginModule } from './core/plugin/plugin.module';
import { PluginRegistryModule } from './core/plugin/plugin-registry.module';
import { CmsModule } from './plugins/cms/cms.module';
import { MemberModule } from './plugins/member/member.module';

@Module({})
export class AppModule {
  static register(): DynamicModule {
    console.log('='.repeat(60));
    console.log('Plugin Registry Center - Loading Configuration...');
    console.log('='.repeat(60));

    const pluginImports: DynamicModule[] = [];

    pluginImports.push(
      PluginRegistryModule.forRoot({
        cms: CmsModule,
        member: MemberModule,
      }),
    );

    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: ['.env', '.env.local'],
        }),
        EventEmitterModule.forRoot(),
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          useFactory: (configService: ConfigService): TypeOrmModuleOptions => ({
            type: 'postgres',
            host: configService.get<string>('DB_HOST', 'localhost'),
            port: configService.get<number>('DB_PORT', 5432),
            username: configService.get<string>('DB_USERNAME', 'postgres'),
            password: configService.get<string>('DB_PASSWORD', 'postgres'),
            database: configService.get<string>('DB_DATABASE', 'plugin_registry'),
            autoLoadEntities: true,
            synchronize: configService.get<boolean>('DB_SYNCHRONIZE', true),
            logging: configService.get<boolean>('DB_LOGGING', false),
          }),
          inject: [ConfigService],
        }),
        UserModule,
        NamespaceModule,
        CustomConfigModule,
        PermissionModule,
        PluginModule,
        ...pluginImports,
      ],
      controllers: [],
      providers: [],
    };
  }
}

export default AppModule;
