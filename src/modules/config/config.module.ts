import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Config, Namespace } from '../../core/entities';
import { ConfigService } from './config.service';
import { ConfigController } from './config.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Config, Namespace])],
  controllers: [ConfigController],
  providers: [ConfigService],
  exports: [ConfigService, TypeOrmModule],
})
export class ConfigModule {}
