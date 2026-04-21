import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { getEnabledPlugins, isPluginEnabled, pluginsConfig } from './plugins.config';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  logger.log('='.repeat(60));
  logger.log('  Plugin Registry Center Starting...');
  logger.log('='.repeat(60));

  const enabledPlugins = getEnabledPlugins();
  logger.log(`Plugins Configuration:`);
  for (const [name, config] of Object.entries(pluginsConfig)) {
    const status = config.enabled ? '✓ ENABLED' : '✗ DISABLED';
    logger.log(`  ${status} - ${name} (${config.metadata?.version || '1.0.0'})`);
  }
  logger.log(`Enabled plugins: ${enabledPlugins.join(', ') || 'None'}`);

  const app = await NestFactory.create(AppModule.register());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const apiPrefix = configService.get<string>('API_PREFIX', 'api');

  app.setGlobalPrefix(apiPrefix);

  app.enableCors({
    origin: true,
    credentials: true,
  });

  await app.listen(port);

  logger.log('='.repeat(60));
  logger.log(`Application is running on: http://localhost:${port}/${apiPrefix}`);
  logger.log(`Environment: ${configService.get<string>('NODE_ENV', 'development')}`);
  logger.log('='.repeat(60));

  const coreRoutes = [
    `POST /${apiPrefix}/users/register - 用户注册`,
    `POST /${apiPrefix}/users/login - 用户登录`,
    `GET  /${apiPrefix}/users/me - 获取当前用户信息`,
    `GET  /${apiPrefix}/namespaces - 获取命名空间列表`,
    `POST /${apiPrefix}/namespaces - 创建命名空间`,
    `GET  /${apiPrefix}/configs - 获取配置列表`,
    `GET  /${apiPrefix}/plugins - 获取插件状态`,
  ];

  logger.log('Core Routes:');
  for (const route of coreRoutes) {
    logger.log(`  ${route}`);
  }

  if (enabledPlugins.length > 0) {
    logger.log('Plugin Routes:');
    if (isPluginEnabled('cms')) {
      logger.log(`  [CMS] GET  /${apiPrefix}/cms/info - CMS插件信息`);
      logger.log(`  [CMS] GET  /${apiPrefix}/cms/articles - 文章列表`);
      logger.log(`  [CMS] POST /${apiPrefix}/cms/articles - 创建文章`);
      logger.log(`  [CMS] GET  /${apiPrefix}/cms/categories - 分类列表`);
    }
    if (isPluginEnabled('member')) {
      logger.log(`  [Member] GET  /${apiPrefix}/members/info - Member插件信息`);
      logger.log(`  [Member] GET  /${apiPrefix}/members - 会员列表`);
      logger.log(`  [Member] POST /${apiPrefix}/members - 创建会员`);
      logger.log(`  [Member] GET  /${apiPrefix}/members/statistics - 会员统计`);
    }
  }

  logger.log('='.repeat(60));
  logger.log('  Plugin Registry Center Started Successfully!');
  logger.log('='.repeat(60));
}

bootstrap();
