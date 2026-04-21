import { Module, DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Member, MemberPointsLog } from './entities/member.entity';
import { MemberService } from './member.service';
import { MemberController } from './member.controller';
import { isPluginEnabled } from '../../plugins.config';

@Module({})
export class MemberModule {
  static register(): DynamicModule {
    const isEnabled = isPluginEnabled('member');

    if (!isEnabled) {
      console.log('[Member Plugin] Plugin is disabled, skipping module registration');
      return {
        module: MemberModule,
        imports: [],
        providers: [],
        controllers: [],
        exports: [],
      };
    }

    console.log('[Member Plugin] Plugin is enabled, registering module');

    return {
      module: MemberModule,
      imports: [TypeOrmModule.forFeature([Member, MemberPointsLog])],
      controllers: [MemberController],
      providers: [MemberService],
      exports: [MemberService, TypeOrmModule],
    };
  }
}
