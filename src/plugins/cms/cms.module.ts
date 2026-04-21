import { Module, DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CmsArticle, CmsCategory } from './entities/cms.entity';
import { CmsService } from './cms.service';
import { CmsController } from './cms.controller';
import { isPluginEnabled } from '../../plugins.config';

@Module({})
export class CmsModule {
  static register(): DynamicModule {
    const isEnabled = isPluginEnabled('cms');

    if (!isEnabled) {
      console.log('[CMS Plugin] Plugin is disabled, skipping module registration');
      return {
        module: CmsModule,
        imports: [],
        providers: [],
        controllers: [],
        exports: [],
      };
    }

    console.log('[CMS Plugin] Plugin is enabled, registering module');

    return {
      module: CmsModule,
      imports: [TypeOrmModule.forFeature([CmsArticle, CmsCategory])],
      controllers: [CmsController],
      providers: [CmsService],
      exports: [CmsService, TypeOrmModule],
    };
  }
}
